import { expect, it } from "vitest";
import { readSmmOrder, readSmmServices, validSmmLink } from "./suntik-xen";

it("reads services nested in categories and keeps only safe fields", () => {
  const list = readSmmServices({ success: true, categories: [{ key: "tiktok", name: "TikTok", serviceCount: 1, services: [{ id: 229, name: "Views +100", interval: "30 min", available: true, secret: "x" }] }] });
  expect(list).toEqual([{ id: 229, label: "TikTok · Views +100 (30 min)", category: "TikTok", available: true }]);
});

it("reads a flat services list and marks unavailable ones", () => {
  expect(readSmmServices({ services: [{ serviceId: "5", name: "Instagram Likes", category: "Instagram", status: "maintenance" }] })[0]).toMatchObject({ id: 5, available: false });
});

it("summarises a successful stream", () => {
  const r = readSmmOrder('data: {"type":"progress","message":"Memproses"}\n\ndata: {"type":"success","message":"Pesanan dikirim"}\n\n');
  expect(r).toEqual({ success: true, message: "Pesanan dikirim", steps: ["Memproses"] });
});

it("reports a failed stream as failure", () => {
  expect(readSmmOrder('data: {"type":"error","message":"Cooldown"}\n\n').success).toBe(false);
  expect(readSmmOrder('data: {"type":"progress","message":"Memeriksa"}\n\n').success).toBe(false);
});

it("accepts only https links", () => {
  expect(validSmmLink("https://vt.tiktok.com/ZSG/")).toBe(true);
  expect(validSmmLink("javascript:alert(1)")).toBe(false);
});
