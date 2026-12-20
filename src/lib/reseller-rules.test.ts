import { describe, expect, it } from "vitest";
import {
  currentPaidMembership,
  effectivePlanPrice,
  membershipCapabilities,
  planCapabilities,
  resellerGate,
} from "./reseller-rules";

const now = new Date("2026-11-09T12:00:00Z");
describe("resellerGate", () => {
  it("rejects users who never joined", () => expect(resellerGate(null, now)).toMatchObject({ allowed: false, code: "NOT_RESELLER" }));
  it("allows an active membership", () => expect(resellerGate({ status: "active", expires_at: "2026-12-01T00:00:00Z" }, now).allowed).toBe(true));
  it("allows lifetime", () => expect(resellerGate({ status: "active", expires_at: null }, now).allowed).toBe(true));
  it("rejects a membership past its end date with the rejoin message", () =>
    expect(resellerGate({ status: "active", expires_at: "2026-11-09T11:59:00Z" }, now)).toEqual({ allowed: false, code: "RESELLER_EXPIRED", message: "Masa langganan habis, silahkan berlangganan lagi." }));
  it("rejects revoked", () => expect(resellerGate({ status: "revoked", expires_at: null }, now).allowed).toBe(false));
});

describe("subscription tier capabilities", () => {
  it("10-day and 7-day gift plans include Auto Create (10x/day Netflix) without Method or Gift Passes", () => {
    const m = { status: "active", expires_at: "2026-11-19T00:00:00Z", duration_days: 10 };
    expect(membershipCapabilities(m, now)).toEqual({
      auto_create: true,
      nf_daily_limit: 10,
      methods: false,
      gift_passes: 0,
    });
    expect(resellerGate(m, now, "auto_create").allowed).toBe(true);
    expect(resellerGate(m, now, "methods")).toMatchObject({ allowed: false, code: "PLAN_UPGRADE_REQUIRED" });
    expect(resellerGate(m, now, "gift_passes")).toMatchObject({ allowed: false, code: "PLAN_UPGRADE_REQUIRED" });
    expect(planCapabilities(7)).toEqual({ auto_create: true, nf_daily_limit: 10, methods: false, gift_passes: 0 });
  });

  it("1-month plan includes Auto Create (50x/day Netflix) without Method or Gift Passes", () => {
    const m = { status: "active", expires_at: "2026-12-09T00:00:00Z", duration_days: 30 };
    expect(membershipCapabilities(m, now)).toEqual({
      auto_create: true,
      nf_daily_limit: 50,
      methods: false,
      gift_passes: 0,
    });
    expect(resellerGate(m, now, "auto_create").allowed).toBe(true);
    expect(resellerGate(m, now, "methods")).toMatchObject({ allowed: false, code: "PLAN_UPGRADE_REQUIRED" });
    expect(resellerGate(m, now, "gift_passes")).toMatchObject({ allowed: false, code: "PLAN_UPGRADE_REQUIRED" });
  });

  it("1-year and lifetime plans include unlimited Auto Create, Method, and 3x 7-day Gift Passes", () => {
    const yearly = { status: "active", expires_at: "2027-11-09T00:00:00Z", duration_days: 365 };
    const lifetime = { status: "active", expires_at: null, duration_days: null };
    const expected = { auto_create: true, nf_daily_limit: null, methods: true, gift_passes: 3 };
    expect(membershipCapabilities(yearly, now)).toEqual(expected);
    expect(membershipCapabilities(lifetime, now)).toEqual(expected);
    expect(resellerGate(yearly, now, "methods").allowed).toBe(true);
    expect(resellerGate(yearly, now, "gift_passes").allowed).toBe(true);
    expect(planCapabilities(365)).toEqual(expected);
  });

  it("gift_pass and admin gift follow the exact capability tier of their gifted duration", () => {
    const gift10 = { status: "active", expires_at: "2026-11-19T00:00:00Z", duration_days: 10, source: "gift" };
    const gift30 = { status: "active", expires_at: "2026-12-09T00:00:00Z", duration_days: 30, source: "gift" };
    const gift365 = { status: "active", expires_at: "2027-11-09T00:00:00Z", duration_days: 365, source: "gift" };
    const giftPass7 = { status: "active", expires_at: "2026-11-16T00:00:00Z", duration_days: 7, source: "gift_pass" };
    expect(membershipCapabilities(gift10, now)).toEqual({ auto_create: true, nf_daily_limit: 10, methods: false, gift_passes: 0 });
    expect(membershipCapabilities(giftPass7, now)).toEqual({ auto_create: true, nf_daily_limit: 10, methods: false, gift_passes: 0 });
    expect(membershipCapabilities(gift30, now)).toEqual({ auto_create: true, nf_daily_limit: 50, methods: false, gift_passes: 0 });
    expect(membershipCapabilities(gift365, now)).toEqual({ auto_create: true, nf_daily_limit: null, methods: true, gift_passes: 3 });
    expect(planCapabilities(null, "gift")).toEqual({ auto_create: true, nf_daily_limit: null, methods: true, gift_passes: 3 });
  });
});

describe("effectivePlanPrice", () => {
  it("uses the promo price when cheaper", () => expect(effectivePlanPrice({ price: 5000, promo_price: 3000 })).toBe(3000));
  it("ignores a promo that is not cheaper", () => expect(effectivePlanPrice({ price: 5000, promo_price: 6000 })).toBe(5000));
  it("uses the normal price without promo", () => expect(effectivePlanPrice({ price: 5000, promo_price: null })).toBe(5000));
});

describe("independent payment sources", () => {
  it("an expired Play subscription does not revoke lifetime access", () => expect(currentPaidMembership([{ status: "expired", expires_at: "2026-11-01T00:00:00Z" }, { status: "active", expires_at: null }], now)?.expires_at).toBe(null));
  it("an expired Play subscription does not hide paid Kasera access", () => expect(currentPaidMembership([{ status: "expired", expires_at: "2026-11-01T00:00:00Z" }, { status: "active", expires_at: "2026-12-01T00:00:00Z" }], now)?.status).toBe("active"));
});
