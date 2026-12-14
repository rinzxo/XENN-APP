import { describe, expect, it } from "vitest";
import { currentPaidMembership, effectivePlanPrice, resellerGate } from "./reseller-rules";

const now = new Date("2026-11-09T12:00:00Z");
describe("resellerGate", () => {
  it("rejects users who never joined", () => expect(resellerGate(null, now)).toMatchObject({ allowed: false, code: "NOT_RESELLER" }));
  it("allows an active membership", () => expect(resellerGate({ status: "active", expires_at: "2026-12-01T00:00:00Z" }, now).allowed).toBe(true));
  it("allows lifetime", () => expect(resellerGate({ status: "active", expires_at: null }, now).allowed).toBe(true));
  it("rejects a membership past its end date with the rejoin message", () =>
    expect(resellerGate({ status: "active", expires_at: "2026-11-09T11:59:00Z" }, now)).toEqual({ allowed: false, code: "RESELLER_EXPIRED", message: "Masa langganan habis, silahkan berlangganan lagi." }));
  it("rejects revoked", () => expect(resellerGate({ status: "revoked", expires_at: null }, now).allowed).toBe(false));
});

describe("effectivePlanPrice", () => {
  it("uses the promo price when cheaper", () => expect(effectivePlanPrice({ price: 5000, promo_price: 3000 })).toBe(3000));
  it("ignores a promo that is not cheaper", () => expect(effectivePlanPrice({ price: 5000, promo_price: 6000 })).toBe(5000));
  it("uses the normal price without promo", () => expect(effectivePlanPrice({ price: 5000, promo_price: null })).toBe(5000));
});

describe('independent payment sources', () => {
  it('an expired Play subscription does not revoke lifetime access', () => expect(currentPaidMembership([{status:'expired',expires_at:'2026-11-01T00:00:00Z'}, {status:'active',expires_at:null}], now)?.expires_at).toBe(null));
  it('an expired Play subscription does not hide paid Kasera access', () => expect(currentPaidMembership([{status:'expired',expires_at:'2026-11-01T00:00:00Z'}, {status:'active',expires_at:'2026-12-01T00:00:00Z'}], now)?.status).toBe('active'));
});
