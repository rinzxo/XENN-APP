import QRCode from "qrcode";
import { toInt, type PayData } from "./payinaja.server";

const KASERA_BASE = "https://pay.kasera.id";

type Transaction = {
  id?: string;
  external_id?: string;
  merchant_ref?: string;
  status?: string;
  amount?: number;
  currency?: string;
  livemode?: boolean;
  expires_at?: string;
  paid_at?: string | null;
  payment?: { type?: string; qr_string?: string };
};

function kaseraApiKey(): string {
  return (process.env["KASERA_API_KEY"] || process.env["UDC_KASERA_PAY_API_KEY"] || "").trim();
}

export function payConfig() {
  return { configured: Boolean(kaseraApiKey()), mode: "production" };
}

async function call(
  path: string,
  body?: Record<string, unknown>,
  idempotencyKey?: string,
): Promise<Transaction | null> {
  const key = kaseraApiKey();
  if (!key) throw new Error("QRIS_NOT_CONFIGURED");
  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  };
  if (idempotencyKey) headers["Idempotency-Key"] = idempotencyKey;
  const res = await fetch(`${KASERA_BASE}${path}`, {
    method: body ? "POST" : "GET",
    headers,
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(25_000),
  });
  if (!res.ok) {
    const error = (await res.json().catch(() => null)) as { error?: { code?: string } } | null;
    console.error("[kasera] request failed", res.status, error?.error?.code || "unknown");
    if (!body) return null;
    throw new Error("QRIS_CREATE_FAILED");
  }
  return (await res.json()) as Transaction;
}

function normalize(t: Transaction): PayData {
  return {
    order_id: t.external_id || t.merchant_ref || "",
    provider_id: t.id,
    // Test-mode payments must never release real stock.
    status: t.livemode === true && t.currency === "IDR" ? t.status : "pending",
    total_amount: t.amount,
    paid_at: t.paid_at,
    expires_at: t.expires_at,
  };
}

export async function payCreate(orderCode: string, amount: number, customerName: string): Promise<PayData> {
  const t = await call(
    "/v1/transactions",
    {
      amount,
      external_id: orderCode,
      merchant_ref: orderCode,
      description: `Pesanan XENSYISME ${orderCode}`,
      customer: { name: customerName.slice(0, 60) || "Customer" },
      checkout: { is_email_required: false, is_phone_required: false, is_name_required: false },
      payment_methods: ["qris"],
      expires_in_minutes: 60,
      send_receipt: false,
    },
    orderCode,
  );
  if (!t?.id || toInt(t.amount) !== amount || t.currency !== "IDR" || t.livemode !== true) {
    throw new Error("QRIS_INVALID_RESPONSE");
  }
  // Kasera can issue the QR payload shortly after creating the request.
  let latest = t;
  if (!latest.payment?.qr_string) {
    latest = (await call(`/v1/transactions/${encodeURIComponent(t.id)}`)) || t;
  }
  if (latest.payment?.type !== "qr" || !latest.payment.qr_string) {
    throw new Error("QRIS_NOT_READY");
  }
  // Emit PNG data URL (not SVG) so React Native <Image> on Android/iOS and web <img> all render QRIS cleanly.
  const qrisImage = await QRCode.toDataURL(latest.payment.qr_string, {
    type: "image/png",
    width: 512,
    margin: 4,
    errorCorrectionLevel: "M",
  });
  return {
    ...normalize(latest),
    qris_image: qrisImage,
  };
}

export async function payStatus(providerId: string): Promise<PayData | null> {
  if (!payConfig().configured) return null;
  const t = await call(`/v1/transactions/${encodeURIComponent(providerId)}`);
  return t?.id === providerId ? normalize(t) : null;
}
