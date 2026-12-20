import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { payCreate, payStatus } from "./kasera.server";

const transaction = {
  id: "payreq_test", external_id: "XEN-TEST", currency: "IDR", amount: 1000,
  livemode: true, status: "succeeded", payment: { type: "qr", qr_string: "test-qr-payload" },
};
beforeEach(() => {
  vi.stubEnv("KASERA_API_KEY", "kp_live_mock_key");
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("Kasera provider confirmation", () => {
  it("reads succeeded with gross amount", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify(transaction))));
    expect(await payStatus("payreq_test")).toMatchObject({ status: "succeeded", total_amount: 1000, order_id: "XEN-TEST" });
  });
  it("never fulfills sandbox payments", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...transaction, livemode: false }))));
    expect(await payStatus("payreq_test")).toMatchObject({ status: "pending" });
  });
  it("never fulfills non-IDR payments", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ ...transaction, currency: "USD" }))));
    expect(await payStatus("payreq_test")).toMatchObject({ status: "pending" });
  });
  it("does not expire stock on failed provider reads", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 503 })));
    expect(await payStatus("payreq_test")).toBeNull();
  });
  it("generates QR locally and sends idempotent QRIS gross total directly to Kasera", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify(transaction)));
    vi.stubGlobal("fetch", fetchMock);
    const data = await payCreate("XEN-TEST", 1000, "Pembeli");
    expect(data.qris_image).toMatch(/^data:image\/png;base64,/);
    const call = fetchMock.mock.calls[0];
    if (!call) throw new Error("Expected a Kasera request");
    const [url, init] = call;
    expect(url).toBe("https://pay.kasera.id/v1/transactions");
    expect(init.headers["Authorization"]).toBe("Bearer kp_live_mock_key");
    expect(JSON.parse(init.body)).toMatchObject({ amount: 1000, payment_methods: ["qris"], external_id: "XEN-TEST" });
    expect(init.headers["Idempotency-Key"]).toBe("XEN-TEST");
  });
});
