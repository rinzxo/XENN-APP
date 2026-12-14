// PayinAja QRIS integration (merchant QRIS via /qris/create2). API key lives in server env only.
// PayinAja has no merchant-payment webhook, so payment is confirmed by polling the transaction status.
export type PayData = {
  /** our order code (PayinAja merchant_ref) */
  order_id: string;
  provider_id?: string | undefined;
  status?: string | undefined;
  total_amount?: string | number | undefined;
  qris_url?: string | null | undefined;
  qris_image?: string | null | undefined;
  paid_at?: string | null | undefined;
  expires_at?: string | undefined;
};

const BASE = "https://payinaja.com/api/v1";

type RawTrx = {
  payinaja_trx_id?: string;
  trx_id?: string;
  merchant_ref?: string;
  status?: string;
  total_amount?: string | number;
  amount_requested?: string | number;
  qris_image_url?: string | null;
  qris_string?: string | null;
  paid_at?: string | null;
};

export function payConfig() {
  const apiKey = process.env["PAYINAJA_API_KEY"];
  return { apiKey, mode: "production", configured: Boolean(apiKey) };
}

function headers() {
  const key = payConfig().apiKey;
  if (!key) throw new Error("QRIS_NOT_CONFIGURED");
  return { "Content-Type": "application/json", Accept: "application/json", "x-api-key": key };
}

export async function payCreate(orderCode: string, amount: number, customerName: string): Promise<PayData> {
  if (!payConfig().configured) throw new Error("QRIS_NOT_CONFIGURED");
  const res = await fetch(`${BASE}/qris/create2`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ amount, reference_id: orderCode, customer_name: customerName.slice(0, 60) || "Customer" }),
  });
  const json = (await res.json().catch(() => null)) as
    | { success?: boolean; message?: string; data?: RawTrx }
    | null;
  const d = json?.data;
  if (!res.ok || !json?.success || !d?.payinaja_trx_id) {
    console.error("[payinaja] create failed", res.status, json?.message);
    throw new Error("QRIS_CREATE_FAILED");
  }
  return {
    order_id: d.merchant_ref ?? orderCode,
    provider_id: d.payinaja_trx_id,
    status: d.status,
    total_amount: d.total_amount ?? d.amount_requested,
    qris_image: d.qris_image_url ?? null,
    qris_url: d.qris_string ?? null,
  };
}

export async function payStatus(providerId: string): Promise<PayData | null> {
  if (!payConfig().configured) return null;
  const res = await fetch(`${BASE}/transaction/${encodeURIComponent(providerId)}`, { headers: headers() });
  const json = (await res.json().catch(() => null)) as { success?: boolean; data?: RawTrx } | null;
  const d = json?.data;
  if (!res.ok || !json?.success || !d) return null;
  return {
    order_id: d.merchant_ref ?? "",
    provider_id: d.trx_id,
    status: d.status,
    total_amount: d.total_amount,
    paid_at: d.paid_at ?? null,
  };
}

export async function payCancel(providerId: string): Promise<void> {
  if (!payConfig().configured) return;
  await fetch(`${BASE}/transaction/${encodeURIComponent(providerId)}/cancel`, { method: "POST", headers: headers() }).catch(() => null);
}

export function toInt(v: string | number | undefined | null): number | null {
  if (v === undefined || v === null || v === "") return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? n : null;
}

const PAID = new Set(["SUCCESS", "SUCCEEDED", "PAID", "SETTLEMENT", "SETTLED", "COMPLETED", "SUKSES", "BERHASIL", "LUNAS"]);
const EXPIRED = new Set(["EXPIRED", "EXPIRE", "KEDALUWARSA"]);
const FAILED = new Set(["FAILED", "FAIL", "CANCEL", "CANCELED", "CANCELLED", "GAGAL", "BATAL"]);
export const isPaidStatus = (s?: string) => PAID.has((s || "").toUpperCase());
export const isExpiredStatus = (s?: string) => EXPIRED.has((s || "").toUpperCase());
export const isFailedStatus = (s?: string) => FAILED.has((s || "").toUpperCase());
