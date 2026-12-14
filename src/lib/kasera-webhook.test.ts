import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { verifyKaseraWebhookSignature } from "./kasera-webhook";

const body = JSON.stringify({ id: "evt_test", type: "payment.paid" });
const secret = "whsec_test";
const now = 1_800_000_000;
const sign = (value = body, timestamp = now) => createHmac("sha256", secret).update(`${timestamp}.${value}`).digest("hex");

describe("Kasera webhook verification", () => {
  it("accepts a valid signed raw body", async () => {
    expect(await verifyKaseraWebhookSignature(body, `t=${now},v1=${sign()}`, secret, now)).toBe(true);
  });
  it("rejects a changed payload and invalid signature", async () => {
    expect(await verifyKaseraWebhookSignature(`${body} `, `t=${now},v1=${sign()}`, secret, now)).toBe(false);
  });
  it("rejects replay older than five minutes", async () => {
    const old = now - 301;
    expect(await verifyKaseraWebhookSignature(body, `t=${old},v1=${sign(body, old)}`, secret, now)).toBe(false);
  });
  it("accepts either signature during secret rotation", async () => {
    expect(await verifyKaseraWebhookSignature(body, `t=${now},v1=${"0".repeat(64)},v1=${sign()}`, secret, now)).toBe(true);
  });
});
