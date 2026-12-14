import { afterEach, expect, it, vi } from "vitest";
import { currentPaidMembership, resellerGate } from "./reseller-rules";

const mocks = vi.hoisted(() => ({ customer: vi.fn(), membership: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: unknown) => options }));
vi.mock("@/lib/customer-api.server", () => ({ getCustomer: mocks.customer }));
vi.mock("@/lib/reseller-api.server", () => ({ membershipState: mocks.membership }));
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });

async function handler(method: "GET" | "POST" = "POST") {
  const { Route } = await import("../routes/api/public/nf-auto-gen");
  return (Route as unknown as { server: { handlers: Record<"GET" | "POST", (arg: { request: Request }) => Promise<Response>> } }).server.handlers[method];
}

it("accepts active owner lifetime despite an expired creator trial", async () => {
  const request = new Request("https://example.test/api/public/nf-auto-gen", { method: "POST", headers: { Authorization: "Bearer test-owner-session", "Content-Type": "application/json" }, body: JSON.stringify({ country: "RANDOM", hcaptchaToken: "test-manual-captcha" }) });
  mocks.customer.mockImplementation(async (req: Request) => req.headers.get("Authorization") === "Bearer test-owner-session" ? { id: "test-owner" } : null);
  mocks.membership.mockImplementation(async () => {
    const now = new Date("2026-12-13T06:00:00Z");
    return resellerGate(currentPaidMembership([{ status: "expired", expires_at: "2026-12-06T00:00:00Z" }, { status: "active", expires_at: null }], now), now);
  });
  const fetcher = vi.fn().mockResolvedValue(Response.json({ success: false }, { status: 503 }));
  vi.stubGlobal("fetch", fetcher);
  const response = await (await handler())({ request });
  expect(response.status).toBe(502);
  expect(mocks.membership).toHaveBeenCalledWith("test-owner", "tools");
  expect(fetcher).toHaveBeenCalledOnce();
  expect(fetcher.mock.calls[0]?.[1]?.headers).not.toHaveProperty("Authorization");
});

it("rejects missing customer sessions before contacting any provider", async () => {
  mocks.customer.mockResolvedValue(null);
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  const response = await (await handler())({ request: new Request("https://example.test/api/public/nf-auto-gen", { method: "POST" }) });
  expect(response.status).toBe(403);
  expect(mocks.membership).not.toHaveBeenCalled();
  expect(fetcher).not.toHaveBeenCalled();
});

it("does not give expired accounts access", async () => {
  mocks.customer.mockResolvedValue({ id: "test-expired" });
  mocks.membership.mockResolvedValue({ allowed: false, message: "Masa langganan habis." });
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  const response = await (await handler())({ request: new Request("https://example.test/api/public/nf-auto-gen", { method: "POST" }) });
  expect(response.status).toBe(403);
  expect(fetcher).not.toHaveBeenCalled();
});

it("requires a manual CAPTCHA before calling the owner generator", async () => {
  mocks.customer.mockResolvedValue({ id: "test-active" });
  mocks.membership.mockResolvedValue({ allowed: true });
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  const response = await (await handler())({ request: new Request("https://example.test/api/public/nf-auto-gen", { method: "POST", body: JSON.stringify({ country: "IN" }) }) });
  expect(response.status).toBe(400);
  expect(fetcher).not.toHaveBeenCalled();
});

it("forwards selected country and one CAPTCHA, but never the customer session", async () => {
  mocks.customer.mockResolvedValue({ id: "test-active" });
  mocks.membership.mockResolvedValue({ allowed: true });
  const fetcher = vi.fn().mockResolvedValue(new Response('data: {"type":"result","token":"test-result"}\n\n'));
  vi.stubGlobal("fetch", fetcher);
  const response = await (await handler())({ request: new Request("https://example.test/api/public/nf-auto-gen", { method: "POST", headers: { Authorization: "Bearer customer-only" }, body: JSON.stringify({ country: "IN", hcaptchaToken: "manually-solved-test" }) }) });
  expect(response.status).toBe(200);
  expect(fetcher.mock.calls[0]?.[0]).toBe("https://nftoken.comdev.cyou/api/generate");
  const options = fetcher.mock.calls[0]?.[1];
  expect(JSON.parse(options.body)).toEqual({ count: 1, country: "IN", stream: true, excludeEmails: [], hcaptchaToken: "manually-solved-test" });
  expect(options.headers).not.toHaveProperty("Authorization");
  expect(options.redirect).toBe("manual");
  expect((await response.json()).links.pc).toBe("https://netflix.com/?nftoken=test-result");
  expect(response.headers.get("Cache-Control")).toContain("no-store");
});

it("loads the owner country list without forwarding customer credentials", async () => {
  mocks.customer.mockResolvedValue({ id: "test-active" });
  mocks.membership.mockResolvedValue({ allowed: true });
  const countries = [{ country_code: "IN", country_name: "India", count: 5895 }];
  const fetcher = vi.fn().mockResolvedValue(Response.json({ status: true, data: { countries } }));
  vi.stubGlobal("fetch", fetcher);
  const response = await (await handler("GET"))({ request: new Request("https://example.test/api/public/nf-auto-gen") });
  expect(response.status).toBe(200);
  expect((await response.json()).countries).toEqual(countries);
  expect(fetcher.mock.calls[0]?.[0]).toBe("https://nftoken.comdev.cyou/api/countries?limit=250");
  expect(fetcher.mock.calls[0]?.[1]).not.toHaveProperty("headers.Authorization");
  expect(fetcher.mock.calls[0]?.[1]?.redirect).toBe("manual");
});

it("does not invent country stock when the owner service blocks access", async () => {
  mocks.customer.mockResolvedValue({ id: "test-active" });
  mocks.membership.mockResolvedValue({ allowed: true });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("Security checkpoint", { status: 429 })));
  const response = await (await handler("GET"))({ request: new Request("https://example.test/api/public/nf-auto-gen") });
  expect(response.status).toBe(502);
  expect((await response.json()).countries).toEqual([]);
});

it("protects country loading too when there is no customer session", async () => {
  mocks.customer.mockResolvedValue(null);
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  const response = await (await handler("GET"))({ request: new Request("https://example.test/api/public/nf-auto-gen") });
  expect(response.status).toBe(403);
  expect(fetcher).not.toHaveBeenCalled();
});

it("returns readable JSON when the initial access check fails", async () => {
  mocks.customer.mockRejectedValue(new Error("temporary database failure"));
  const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  const response = await (await handler("GET"))({ request: new Request("https://example.test/api/public/nf-auto-gen") });
  expect(response.status).toBe(503);
  expect(response.headers.get("content-type")).toContain("application/json");
  expect((await response.json()).error).toBe("Pemeriksaan akses sedang terganggu. Coba lagi.");
  expect(fetcher).not.toHaveBeenCalled();
});