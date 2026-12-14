import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { isExpiredStatus, isFailedStatus, isPaidStatus, payCancel, payStatus, toInt, type PayData } from "./payinaja.server";
import { payStatus as kaseraStatus } from "./kasera.server";

type OrderRow = {
  id: string;
  order_code: string;
  order_type: string;
  payment_status: string;
  provider_amount: number | null;
  provider_signature: string | null;
};

/**
 * Apply a provider-confirmed status to an order. Idempotent: the DB functions
 * lock the order row and skip if it is already paid.
 */
export async function applyProviderStatus(order: OrderRow, data: PayData): Promise<string> {
  if (order.payment_status !== "pending") return order.payment_status;
  if (data.order_id !== order.order_code) return order.payment_status;

  if (isPaidStatus(data.status)) {
    const total = toInt(data.total_amount);
    if (order.provider_amount == null || total == null || total !== order.provider_amount) {
      console.error("[orders] amount mismatch", order.order_code);
      return "pending";
    }
    if (order.order_type === "balance_topup") {
      const { error } = await supabaseAdmin.rpc("finalize_topup", { _order: order.id, _provider_amount: total });
      if (error) throw error;
    } else if (order.order_type === "product") {
      const { data: result, error } = await supabaseAdmin.rpc("finalize_paid_order", { _order: order.id, _provider_amount: total });
      if (error) throw error;
      if (result === "paid_no_stock") return "paid_no_stock";
    } else {
      const { error } = await supabaseAdmin.rpc("finalize_subscription_order", { _order: order.id, _provider_amount: total });
      if (error) throw error;
    }
    return "paid";
  }
  if (isExpiredStatus(data.status)) {
    await supabaseAdmin.rpc("expire_order", { _order: order.id, _status: "expired" });
    return "expired";
  }
  if (isFailedStatus(data.status)) {
    await supabaseAdmin.rpc("expire_order", { _order: order.id, _status: "failed" });
    return "failed";
  }
  return "pending";
}

export async function checkOrderWithProvider(orderId: string, source: string): Promise<string> {
  const { data: order } = await supabaseAdmin
    .from("orders")
    .select("id, order_code, order_type, payment_status, fulfillment_status, provider_amount, provider_signature, provider_order_id, provider, expires_at")
    .eq("id", orderId)
    .single();
  if (!order) throw new Error("ORDER_NOT_FOUND");
  if (order.payment_status !== "pending") return order.payment_status === "paid" && order.fulfillment_status === "failed" ? "paid_no_stock" : order.payment_status;
  const pastDue = Boolean(order.expires_at && new Date(order.expires_at).getTime() < Date.now());
  if (!order.provider_order_id) {
    if (pastDue) {
      await supabaseAdmin.rpc("expire_order", { _order: order.id, _status: "expired" });
      return "expired";
    }
    return "pending";
  }
  const kasera = order.provider === "kasera";
  let data = kasera ? await kaseraStatus(order.provider_order_id) : await payStatus(order.provider_order_id);
  // Past the payment window and still unpaid: cancel at PayinAja, then re-read so a
  // last-second payment is still honoured.
  if (!kasera && pastDue && (!data || !isPaidStatus(data.status))) {
    await payCancel(order.provider_order_id);
    data = await payStatus(order.provider_order_id);
    if (!data || !isPaidStatus(data.status)) {
      await supabaseAdmin.rpc("expire_order", { _order: order.id, _status: "expired" });
      return "expired";
    }
  }
  if (!data) return "pending";
  await supabaseAdmin.from("payment_events").insert({
    order_id: order.id,
    provider: order.provider,
    source,
    event_status: data.status ?? null,
    signature_valid: null,
    payload_safe: { status: data.status, total_amount: data.total_amount, paid_at: data.paid_at ?? null },
    processed_at: new Date().toISOString(),
  });
  return applyProviderStatus(order, data);
}

/** Re-check a customer's recent pending orders (PayinAja has no payment webhook). */
export async function syncPendingOrders(customerId: string) {
  const { data } = await supabaseAdmin
    .from("orders")
    .select("id")
    .eq("customer_id", customerId)
    .eq("payment_status", "pending")
    .gte("created_at", new Date(Date.now() - 24 * 3600_000).toISOString())
    .order("created_at", { ascending: false })
    .limit(3);
  await Promise.all((data ?? []).map(async (o) => {
    try {
      await checkOrderWithProvider(o.id, "auto_sync");
    } catch (e) {
      console.error("[orders] sync failed", e);
    }
  }));
}
