import { afterEach, describe, expect, it, vi } from "vitest";
import { applyJaspayMarkup, clearJaspayCatalogCache, listJaspayProducts } from "./jaspay.server";

vi.mock("./feature-maintenance.server", () => ({ assertFeatureOpen: vi.fn() }));

afterEach(() => {
  clearJaspayCatalogCache();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("Jaspay connector", () => {
  it("applies 2% markup rounded up to Jaspay unit prices", () => {
    expect(applyJaspayMarkup(10000)).toBe(10200);
    expect(applyJaspayMarkup(1250)).toBe(1275);
    expect(applyJaspayMarkup(1001)).toBe(1022);
  });

  it("reads catalog through the gateway with 2% markup and caches it", async () => {
    vi.stubEnv("UDC_JASPAY_API_KEY", "test-connection");
    vi.stubEnv("LOVABLE_API_KEY", "test-gateway");
    const request = vi.fn().mockResolvedValue(Response.json({
      products: [{ key: "canva", name: "Canva Pro", unit_price: 10000, qty_max: 5 }],
    }));
    vi.stubGlobal("fetch", request);
    const first = await listJaspayProducts();
    const second = await listJaspayProducts();
    expect(request).toHaveBeenCalledTimes(1);
    expect(first.products[0]?.unit_price).toBe(10200);
    expect(second.products[0]?.unit_price).toBe(10200);
    const call = request.mock.calls[0];
    if (!call) throw new Error("Catalog was not requested");
    expect(call[0]).toBe("https://connector-gateway.lovable.dev/udc_jaspay/v1/products");
    expect(call[1].method).toBeUndefined();
    expect(call[1].headers.get("X-Connection-Api-Key")).toBe("test-connection");
    expect(call[1].headers.get("Authorization")).toBe("Bearer test-gateway");
  });
});