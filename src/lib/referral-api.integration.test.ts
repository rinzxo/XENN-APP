import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash, randomBytes, randomUUID } from "node:crypto";

const url = process.env["SUPABASE_URL"];
const service = process.env["SUPABASE_SERVICE_ROLE_KEY"];
const app = "http://localhost:8080";
const customerId = randomUUID();
const productId = randomUUID();
const token = randomBytes(32).toString("base64url");
const apiKey = `XENSY_${randomBytes(32).toString("base64url")}`;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
let createdCustomer = false;
let createdProduct = false;

async function db(path: string, method = "GET", body?: unknown) {
  if (!url || !service) throw new Error("Integration test credentials unavailable");
  const response = await fetch(`${url}/rest/v1/${path}`, {
    method,
    headers: { apikey: service, ...(service.startsWith("sb_") ? {} : { Authorization: `Bearer ${service}` }), "Content-Type": "application/json", Prefer: "return=minimal" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`Fixture request failed: ${response.status}`);
}
async function referral(body: unknown) {
  const response = await fetch(`${app}/api/public/referral`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  return { status: response.status, data: await response.json() };
}
async function catalog(params = "") {
  const response = await fetch(`${app}/api/public/v1/products${params}`, { headers: { "X-API-Key": apiKey } });
  return { status: response.status, data: await response.json() };
}

describe.skipIf(!url || !service)("real referral and read-only Developer API", () => {
  beforeAll(async () => {
    await db("customers", "POST", { id: customerId, token_hash: digest(token), display_name: "QA Referral API" });
    createdCustomer = true;
    await db("api_keys", "POST", { customer_id: customerId, key_hash: digest(apiKey), key_prefix: "XENSY_QA" });
  });
  afterAll(async () => {
    if (createdProduct) {
      await db(`product_stock?product_id=eq.${productId}`, "DELETE");
      await db(`products?id=eq.${productId}`, "DELETE");
    }
    if (createdCustomer) {
      for (const table of ["referral_accounts", "api_keys", "reseller_memberships"]) await db(`${table}?customer_id=eq.${customerId}`, "DELETE");
      await db(`customers?id=eq.${customerId}`, "DELETE");
    }
  });
  it("akun tanpa langganan dapat membuka referral dan mengajukan kreator", async () => {
    const state = await referral({ action: "state" });
    expect(state.status).toBe(200);
    expect(state.data.eligible).toBe(true);
    expect(state.data.membership).toBeNull();
    const apply = await referral({ action: "apply_creator", full_name: "QA Creator", tiktok_name: "@qa_creator", tiktok_url: "https://www.tiktok.com/@qa_creator", instagram_url: "", youtube_url: "" });
    expect(apply.status).toBe(200);
    expect(apply.data.account.creator_status).toBe("pending");
    expect(apply.data.account.available_balance).toBe(0);
  });
  it("pilihan Kreator Preset tidak bisa dikembalikan menjadi Member Biasa", async () => {
    const blocked = await referral({ action: "set_mode", mode: "member" });
    expect(blocked.status).toBe(400);
    expect(String(blocked.data.error)).toContain("Kreator Preset");
    const keep = await referral({ action: "set_mode", mode: "creator" });
    expect(keep.status).toBe(200);
    expect(keep.data.account.referral_mode).toBe("creator");
  });
  it("API tetap menolak key yang pemiliknya belum berlangganan", async () => {
    const response = await catalog();
    expect(response.status).toBe(403);
    expect(response.data.ok).toBe(false);
  });
  it("key yang sama membaca katalog baru dan jumlah stok akurat tanpa pembelian", async () => {
    await db("reseller_memberships", "POST", { customer_id: customerId, plan_name_snapshot: "QA read-only gift", source: "gift", status: "active", expires_at: new Date(Date.now() + 600000).toISOString() });
    const before = await catalog();
    expect(before.status).toBe(200);
    await db("products", "POST", { id: productId, name: "QA Dynamic Catalog", price: 1000, logo_url: "/favicon.png", display_order: -100000 });
    createdProduct = true;
    // More than the Data API's default row cap: stock must not stop at 1000.
    await db("product_stock", "POST", Array.from({ length: 1001 }, () => ({ product_id: productId, stock_type: "link", status: "available", enc_link: "QA encrypted-placeholder" })));
    const after = await catalog("?limit=1&offset=0");
    expect(after.status).toBe(200);
    expect(after.data.total).toBe(before.data.total + 1);
    expect(after.data.products[0].id).toBe(productId);
    expect(after.data.products[0].stock).toBe(1001);
    expect(after.data.products[0].logo_url).toBe(`${app}/favicon.png`);
    const balance = await fetch(`${app}/api/public/v1/balance`, { headers: { Authorization: `Bearer ${apiKey}` } }).then((r) => r.json());
    expect(balance.balance).toBe(0);
    expect((await catalog("?limit=201")).status).toBe(400);
  }, 30000);
});