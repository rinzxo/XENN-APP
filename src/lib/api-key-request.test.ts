import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

const html = readFileSync("src/customer/app.html", "utf8");
const start = html.indexOf("async function walletTestKey()");
const end = html.indexOf("async function loadWallet()", start);
const source = html.slice(start, end);

function harness(response: { status: number; body: unknown }) {
  const elements = new Map<string, { disabled: boolean; innerText: string; classList: { remove: ReturnType<typeof vi.fn> } }>();
  const fetch = vi.fn(async () => ({ ok: response.status === 200, status: response.status, json: async () => response.body }));
  const context = {
    state: { hasAccessCode: true }, apiKeyFull: "XENSY_test_only", fetch,
    performance: { now: () => 10 }, AbortSignal,
    showResellerWarning: vi.fn(), showToast: vi.fn(), rupiah: (n: number) => String(n),
    document: { getElementById: (id: string) => {
      if (!elements.has(id)) elements.set(id, { disabled: false, innerText: "", classList: { remove: vi.fn() } });
      return elements.get(id);
    } },
  };
  const test = runInNewContext(`${source}; walletTestKey`, context) as () => Promise<void>;
  return { test, fetch, context, elements };
}

describe("Developer API key request", () => {
  it("validates using a read-only balance request, never a purchase", async () => {
    const h = harness({ status: 200, body: { ok: true, balance: 25000, currency: "IDR" } });
    await h.test();
    expect(h.fetch).toHaveBeenCalledTimes(1);
    expect(h.fetch).toHaveBeenCalledWith("/api/public/v1/balance", expect.objectContaining({ method: "GET", headers: { Authorization: "Bearer XENSY_test_only" } }));
    expect(h.elements.get("walletBalance")?.innerText).toBe("25000");
    expect(JSON.parse(h.elements.get("apiTestResponse")?.innerText || "null")).toEqual({ ok: true, balance: 25000, currency: "IDR" });
  });
  it("retains the actual rejection instead of reporting success", async () => {
    const h = harness({ status: 403, body: { ok: false, error: "RESELLER_EXPIRED", message: "Masa Reseller habis, silahkan join ulang." } });
    await h.test();
    expect(JSON.parse(h.elements.get("apiTestResponse")?.innerText || "null").error).toBe("RESELLER_EXPIRED");
    expect(h.elements.has("walletBalance")).toBe(false);
  });
  it("does not send requests for free customers", async () => {
    const h = harness({ status: 200, body: {} });
    h.context.state.hasAccessCode = false;
    await h.test();
    expect(h.fetch).not.toHaveBeenCalled();
    expect(h.context.showResellerWarning).toHaveBeenCalledOnce();
  });
  it("does not expose the API key in displayed results", async () => {
    const h = harness({ status: 200, body: { ok: true, balance: 0, currency: "IDR", unexpected_key: "XENSY_test_only" } });
    await h.test();
    expect(h.elements.get("apiTestResponse")?.innerText).not.toContain("XENSY_test_only");
  });
});