import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), products: vi.fn(), purchase: vi.fn(), status: vi.fn() }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from, rpc: mocks.rpc } }));
vi.mock("./ppob.server", () => ({ getPpobApiProducts: mocks.products, createPpobBalanceOrderForApi: mocks.purchase, getPpobOrderStatusForApi: mocks.status }));

import { handleResellerExtendedApi } from "./reseller-extended.server";

beforeEach(() => vi.clearAllMocks());

it.each(["jaspay/products", "jaspay/orders", "jaspay/orders/123", "auto-create/future-service", "nf-xen", "nf-xen-v2", "nf-auto-gen", "free-nokos", "suntik-xen"])("rejects GET and POST %s without provider or balance access", async (path) => {
  for (const method of ["GET", "POST"]) {
    const response = await handleResellerExtendedApi(path, new Request(`https://example.test/api/public/v1/${path}`, { method }), "test-customer");
    expect(response?.status).toBe(403);
    expect(await response?.json()).toMatchObject({ ok: false, error: "FORBIDDEN_FEATURE" });
  }
  for (const mock of Object.values(mocks)) expect(mock).not.toHaveBeenCalled();
});

it("continues to return PPOB catalog products", async () => {
  mocks.products.mockResolvedValue([{ product_code: "ML5", name: "5 Diamonds", game_name: "Mobile Legends", category: "game" }]);
  const response = await handleResellerExtendedApi("ppob/products", new Request("https://example.test/api/public/v1/ppob/products"), "test-customer");
  expect(response?.status).toBe(200);
  expect(await response?.json()).toMatchObject({ ok: true, count: 1 });
  expect(mocks.products).toHaveBeenCalledOnce();
});