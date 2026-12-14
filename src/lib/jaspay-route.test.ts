import { afterEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  customer: vi.fn(),
  rawProducts: vi.fn(),
  purchase: vi.fn(),
  order: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
  payCreate: vi.fn(),
}));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/customer-api.server", () => ({ getCustomer: mocks.customer }));
vi.mock("@/lib/kasera.server", () => ({ payCreate: mocks.payCreate }));
vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: { rpc: mocks.rpc, from: mocks.from },
}));
vi.mock("@/lib/jaspay.server", () => ({
  listJaspayProducts: vi.fn(),
  listRawJaspayProducts: mocks.rawProducts,
  applyJaspayMarkup: (n: number) => Math.ceil(n * 1.02),
  createJaspayOrder: mocks.purchase,
  getJaspayOrder: mocks.order,
}));

afterEach(() => vi.clearAllMocks());

async function handlers() {
  const { Route } = await import("../routes/api/public/jaspay");
  return (Route as unknown as { server: { handlers: Record<"GET" | "POST", (args: { request: Request }) => Promise<Response>> } }).server.handlers;
}

it("rejects purchase with 402 when customer Saldo Xensyisme is insufficient", async () => {
  mocks.customer.mockResolvedValue({ id: "test-customer" });
  mocks.rawProducts.mockResolvedValue([{ key: "picsart", name: "Picsart", unit_price: 10000, qty_max: 5 }]);
  mocks.rpc.mockResolvedValue({ data: null, error: { message: "INSUFFICIENT_BALANCE" } });
  const response = await (await handlers()).POST({ request: new Request("https://example.test/api/public/jaspay", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ product: "picsart", qty: 1, idempotencyKey: "test-order" }),
  }) });
  expect(response.status).toBe(402);
  expect(mocks.purchase).not.toHaveBeenCalled();
});

it("does not reveal provider account results for another customer's order", async () => {
  mocks.customer.mockResolvedValue({ id: "test-customer" });
  mocks.from.mockReturnValue({
    select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: () => Promise.resolve({ data: null }) }) }) }),
  });
  const response = await (await handlers()).GET({ request: new Request("https://example.test/api/public/jaspay?orderId=API-TEST") });
  expect(response.status).toBe(404);
  expect(mocks.order).not.toHaveBeenCalled();
});

it.each(["qris", "balance"])("rejects missing account mode before %s payment", async (paymentMethod) => {
  mocks.customer.mockResolvedValue({ id: "test-customer" });
  mocks.rawProducts.mockResolvedValue([{ key: "zoom", name: "Zoom", unit_price: 1500, qty_max: 10, options: { mode: { pilihan: ["sendiri", "baru"] }, password: { opsional: true } } }]);
  const response = await (await handlers()).POST({ request: new Request("https://example.test/api/public/jaspay", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ product: "zoom", qty: 1, idempotencyKey: "test-mode", paymentMethod, password: "NewPass123!" }),
  }) });
  expect(response.status).toBe(400);
  expect(mocks.rpc).not.toHaveBeenCalled();
  expect(mocks.purchase).not.toHaveBeenCalled();
  expect(mocks.from).not.toHaveBeenCalled();
  expect(mocks.payCreate).not.toHaveBeenCalled();
});

it("sends own credentials without a new-account password on balance checkout", async () => {
  mocks.customer.mockResolvedValue({ id: "test-customer" });
  mocks.rawProducts.mockResolvedValue([{ key: "zoom", name: "Zoom", unit_price: 2000, qty_max: 10, options: { mode: { pilihan: ["sendiri", "baru"] }, password: { opsional: true } } }]);
  mocks.rpc.mockResolvedValue({ data: "local-order", error: null });
  mocks.purchase.mockResolvedValue({ id: "provider-order", status: "processing" });
  mocks.from.mockReturnValue({ update: () => ({ eq: () => Promise.resolve({ error: null }) }) });
  const response = await (await handlers()).POST({ request: new Request("https://example.test/api/public/jaspay", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ product: "zoom", qty: 1, idempotencyKey: "test-own", paymentMethod: "balance", mode: "sendiri", accounts: ["buyer@example.com:OwnPass123!"], password: "should-not-send" }),
  }) });
  expect(response.status).toBe(200);
  expect(mocks.purchase).toHaveBeenCalledWith(expect.objectContaining({ mode: "sendiri", accounts: ["buyer@example.com:OwnPass123!"] }));
  expect(mocks.purchase.mock.calls[0]?.[0]).not.toHaveProperty("password");
});

it("preserves new-account password only in QRIS fulfillment payload", async () => {
  mocks.customer.mockResolvedValue({ id: "test-customer" });
  mocks.rawProducts.mockResolvedValue([{ key: "zoom", name: "Zoom", unit_price: 1500, qty_max: 10, options: { mode: { pilihan: ["sendiri", "baru"] }, password: { opsional: true } } }]);
  mocks.payCreate.mockResolvedValue({ provider_id: "test-payment", qris_image: "test-qr" });
  const insert = vi.fn((_row: Record<string, unknown>) => ({ select: () => ({ single: () => Promise.resolve({ data: { id: "new-qris-order" }, error: null }) }) }));
  mocks.from.mockReturnValue({ insert });
  const response = await (await handlers()).POST({ request: new Request("https://example.test/api/public/jaspay", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ product: "zoom", qty: 1, idempotencyKey: "test-new", paymentMethod: "qris", mode: "baru", password: "NewPass123!", accounts: ["unused@example.com:unused"] }),
  }) });
  expect(response.status).toBe(200);
  expect(insert.mock.calls[0]?.[0]).toEqual(expect.objectContaining({ order_payload: { mode: "baru", password: "NewPass123!" } }));
  expect(mocks.purchase).not.toHaveBeenCalled();
});