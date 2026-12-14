import { assertFeatureOpen } from "./feature-maintenance.server";

const JASPAY_BASE = "https://connector-gateway.lovable.dev/udc_jaspay/v1";
export const JASPAY_MARKUP_RATE = 0.02;
const CACHE_TTL_MS = 5 * 60 * 1000;

let rawCatalogCache: { at: number; products: JaspayProduct[] } | null = null;

export function applyJaspayMarkup(unitPrice: number): number {
  if (!Number.isFinite(unitPrice) || unitPrice <= 0) return 0;
  return Math.ceil(unitPrice * (1 + JASPAY_MARKUP_RATE));
}

export function clearJaspayCatalogCache() {
  rawCatalogCache = null;
}

export interface JaspayProduct {
  key: string;
  name: string;
  unit_price: number;
  qty_max: number;
  options?: Record<string, unknown>;
}

function getCredentials() {
  const key = process.env["UDC_JASPAY_API_KEY"]?.trim();
  const gatewayKey = process.env["LOVABLE_API_KEY"]?.trim();
  if (!key || !gatewayKey) {
    throw new Error("API Key Jaspay belum dikonfigurasi oleh admin.");
  }
  return { key, gatewayKey };
}

async function jaspayFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const { key, gatewayKey } = getCredentials();
  const headers = new Headers(init?.headers);
  headers.set("Authorization", `Bearer ${gatewayKey}`);
  headers.set("X-Connection-Api-Key", key);
  if (init?.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const res = await fetch(`${JASPAY_BASE}${path}`, {
    ...init,
    headers,
    signal: AbortSignal.timeout(25_000),
  });
  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    const msg =
      typeof data?.["message"] === "string"
        ? data["message"]
        : typeof data?.["error"] === "string"
          ? data["error"]
          : `Gagal menghubungi layanan Jaspay (${res.status}).`;
    throw new Error(msg);
  }
  return data as T;
}

export async function listRawJaspayProducts(): Promise<JaspayProduct[]> {
  await assertFeatureOpen("jaspay");
  if (rawCatalogCache && Date.now() - rawCatalogCache.at < CACHE_TTL_MS) {
    return rawCatalogCache.products;
  }
  const data = await jaspayFetch<{ products?: JaspayProduct[] }>("/products");
  const products = Array.isArray(data?.products) ? data.products : [];
  rawCatalogCache = { at: Date.now(), products };
  return products;
}

export async function listJaspayProducts(): Promise<{ products: JaspayProduct[] }> {
  const raw = await listRawJaspayProducts();
  return {
    products: raw.map((p) => ({
      ...p,
      unit_price: applyJaspayMarkup(p.unit_price),
    })),
  };
}

export async function createJaspayOrder(input: {
  product: string;
  qty: number;
  idempotencyKey: string;
  variant?: string;
  mode?: "sendiri" | "baru";
  duration?: number;
  login?: string;
  password?: string;
  accounts?: string[];
  garansi?: "none" | "backfree";
  expected_total?: number;
}) {
  await assertFeatureOpen("jaspay");
  const body: Record<string, unknown> = {
    product: input.product,
    qty: input.qty,
  };
  const options: Record<string, unknown> = {};
  if (input.variant) options["variant"] = input.variant;
  if (input.mode) options["mode"] = input.mode;
  if (typeof input.duration === "number") options["duration"] = input.duration;
  if (input.login) options["login"] = input.login;
  if (input.password) options["password"] = input.password;
  if (Array.isArray(input.accounts) && input.accounts.length > 0) options["accounts"] = input.accounts;
  if (input.garansi) options["garansi"] = input.garansi;
  if (Object.keys(options).length > 0) body["options"] = options;
  if (typeof input.expected_total === "number") body["expected_total"] = input.expected_total;

  return jaspayFetch<{ id: string; status: string }>("/orders", {
    method: "POST",
    headers: { "Idempotency-Key": input.idempotencyKey },
    body: JSON.stringify(body),
  });
}

export async function getJaspayOrder(orderId: string) {
  const cleanId = orderId.trim();
  if (!cleanId || !/^[A-Za-z0-9_-]{4,80}$/.test(cleanId)) {
    throw new Error("ID order tidak valid.");
  }
  return jaspayFetch<Record<string, unknown>>(`/orders/${encodeURIComponent(cleanId)}`);
}