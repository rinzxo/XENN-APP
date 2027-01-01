import { describe, expect, it } from "vitest";
import {
  computeUpgradePrice,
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
  it("trial and gift_pass unlock all Auto Create tools with 10x/day shared limit and are non-VIP", () => {
    const trial = { status: "active", expires_at: "2026-11-10T00:00:00Z", duration_days: 0, source: "trial" };
    const giftPass = { status: "active", expires_at: "2026-11-16T00:00:00Z", duration_days: 7, source: "gift_pass" };
    const expected = { auto_create: true, nf_daily_limit: 10, methods: false, gift_passes: 0, developer: false };
    expect(membershipCapabilities(trial, now)).toEqual(expected);
    expect(membershipCapabilities(giftPass, now)).toEqual(expected);
    expect(resellerGate(trial, now, "auto_create").allowed).toBe(true);
    expect(resellerGate(trial, now, "methods")).toMatchObject({ allowed: false, code: "PLAN_UPGRADE_REQUIRED" });
    expect(resellerGate(trial, now, "developer")).toMatchObject({ allowed: false, code: "PLAN_UPGRADE_REQUIRED" });
    expect(resellerGate(giftPass, now, "gift_passes")).toMatchObject({ allowed: false, code: "PLAN_UPGRADE_REQUIRED" });
  });

  it("existing paid plans below VIP (10-day, 1-month, 150k Lifetime) have unlimited Auto Create without VIP Method/Gifts", () => {
    const d10 = { status: "active", expires_at: "2026-11-19T00:00:00Z", duration_days: 10, source: "subscription" };
    const m1 = { status: "active", expires_at: "2026-12-09T00:00:00Z", duration_days: 30, source: "subscription" };
    const basic150 = { status: "active", expires_at: null, duration_days: null, source: "subscription", plan_name_snapshot: "Lifetime", price: 150000 };
    const expected = { auto_create: true, nf_daily_limit: null, methods: false, gift_passes: 0, developer: false };
    expect(membershipCapabilities(d10, now)).toEqual(expected);
    expect(membershipCapabilities(m1, now)).toEqual(expected);
    expect(membershipCapabilities(basic150, now)).toEqual(expected);
    expect(resellerGate(d10, now, "auto_create").allowed).toBe(true);
    expect(resellerGate(d10, now, "methods")).toMatchObject({ allowed: false, code: "PLAN_UPGRADE_REQUIRED" });
    expect(resellerGate(basic150, now, "developer")).toMatchObject({ allowed: false, code: "PLAN_UPGRADE_REQUIRED" });
    expect(resellerGate(basic150, now, "gift_passes")).toMatchObject({ allowed: false, code: "PLAN_UPGRADE_REQUIRED" });
  });

  it("VIP plans (300k Lifetime VIP, 1-year, owner) include unlimited Auto Create, Method, and 3x Gift Passes", () => {
    const yearly = { status: "active", expires_at: "2027-11-09T00:00:00Z", duration_days: 365 };
    const vip = { status: "active", expires_at: null, duration_days: null, source: "subscription", plan_name_snapshot: "Lifetime VIP", price: 300000 };
    const expected = { auto_create: true, nf_daily_limit: null, methods: true, gift_passes: 3, developer: true };
    expect(membershipCapabilities(yearly, now)).toEqual(expected);
    expect(membershipCapabilities(vip, now)).toEqual(expected);
    expect(resellerGate(vip, now, "methods").allowed).toBe(true);
    expect(resellerGate(vip, now, "developer").allowed).toBe(true);
    expect(resellerGate(vip, now, "gift_passes").allowed).toBe(true);
    expect(planCapabilities(null, "owner")).toEqual(expected);
    // Promo price below 300k on "Lifetime VIP" must NEVER strip VIP perks.
    expect(planCapabilities(null, "subscription", "Lifetime VIP", 210000)).toEqual(expected);
  });

  it("admin gift tier separates Reguler (65k-like) and VIP (300k-like) across all durations", () => {
    const regulerCaps = { auto_create: true, nf_daily_limit: null, methods: false, gift_passes: 0, developer: false };
    const vipCaps = { auto_create: true, nf_daily_limit: null, methods: true, gift_passes: 3, developer: true };
    expect(planCapabilities(30, "gift", "Gift Reguler 30 Hari")).toEqual(regulerCaps);
    expect(planCapabilities(365, "gift", "Gift Reguler 365 Hari")).toEqual(regulerCaps);
    expect(planCapabilities(null, "gift", "Gift Reguler Lifetime")).toEqual(regulerCaps);
    expect(planCapabilities(7, "gift", "Gift VIP 7 Hari")).toEqual(vipCaps);
    expect(planCapabilities(30, "gift", "Gift VIP 30 Hari")).toEqual(vipCaps);
    expect(planCapabilities(null, "gift", "Gift VIP Lifetime")).toEqual(vipCaps);
  });

  it("calculates difference-only upgrade price when upgrading from paid non-VIP to VIP", () => {
    expect(computeUpgradePrice(300000, 65000, true)).toEqual({ upgrade_price: 235000, upgrade_credit: 65000 });
    expect(computeUpgradePrice(210000, 65000, true)).toEqual({ upgrade_price: 145000, upgrade_credit: 65000 });
    expect(computeUpgradePrice(150000, 150000, true)).toBeNull();
    expect(computeUpgradePrice(300000, 65000, false)).toBeNull();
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
