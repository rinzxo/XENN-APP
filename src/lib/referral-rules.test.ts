import { describe, expect, it } from "vitest";
import { creatorApplicationSchema, referralCodeSchema, referralRewardFor, REFERRAL_MIN_WITHDRAWAL, REFERRAL_SIGNUP_BONUS, withdrawalSchema } from "./referral-rules";

describe("aturan referral", () => {
  it("member mendapat Rp1.000 dan kreator terverifikasi Rp2.000", () => {
    expect(referralRewardFor("member")).toBe(1000);
    expect(referralRewardFor("pending")).toBe(1000);
    expect(referralRewardFor("approved")).toBe(2000);
  });
  it("pengguna baru yang memakai kode referral mendapat bonus Saldo Xensyisme Rp800", () => {
    expect(REFERRAL_SIGNUP_BONUS).toBe(800);
    expect(referralCodeSchema.safeParse("xen1234abcd").success).toBe(true);
    expect(referralCodeSchema.safeParse("INVALID").success).toBe(false);
  });
  it("penarikan minimal Rp10.000", () => {
    expect(REFERRAL_MIN_WITHDRAWAL).toBe(10000);
    expect(withdrawalSchema.safeParse({ amount: 9999, method: "dana", destination_name: "Budi", destination_number: "08123456789", bank_name: "" }).success).toBe(false);
  });
  it("TikTok wajib, Instagram dan YouTube opsional", () => {
    const value = { full_name: "Kreator Xen", tiktok_name: "@xen", tiktok_url: "https://www.tiktok.com/@xen", instagram_url: "", youtube_url: "" };
    expect(creatorApplicationSchema.safeParse(value).success).toBe(true);
    expect(creatorApplicationSchema.safeParse({ ...value, tiktok_url: "https://instagram.com/xen" }).success).toBe(false);
  });
  it("bank wajib memiliki nama bank", () => {
    expect(withdrawalSchema.safeParse({ amount: 10000, method: "bank", destination_name: "Budi", destination_number: "1234567890", bank_name: "" }).success).toBe(false);
  });
});
