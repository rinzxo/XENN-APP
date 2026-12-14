import { afterEach, expect, it, vi } from "vitest";
import { customerSessionHeaders } from "./customer-session";

afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

it("sends the signed-in storefront session to internal tools", () => {
  localStorage.setItem("xensy_token", "test-session-not-a-real-credential");
  expect(customerSessionHeaders("application/json")).toEqual({ "Content-Type": "application/json", Authorization: "Bearer test-session-not-a-real-credential" });
});

it("does not set JSON content type on image uploads", () => {
  localStorage.setItem("xensy_token", "test-session");
  expect(customerSessionHeaders()).toEqual({ Authorization: "Bearer test-session" });
});

it("sends no fabricated identity for guests", () => {
  expect(customerSessionHeaders()).toEqual({});
});

it("allows cookie-based sessions when browser storage is unavailable", () => {
  vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("storage blocked"); });
  expect(customerSessionHeaders("application/json")).toEqual({ "Content-Type": "application/json" });
});