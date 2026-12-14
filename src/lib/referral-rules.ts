import { z } from "zod";

export const REFERRAL_MEMBER_REWARD = 1000;
export const REFERRAL_CREATOR_REWARD = 2000;
export const REFERRAL_SIGNUP_BONUS = 800;
export const REFERRAL_MIN_WITHDRAWAL = 10000;
export const CREATOR_TRIAL_DAYS = 7;

export const referralCodeSchema = z.string().trim().toUpperCase().regex(/^XEN[A-F0-9]{8}$/, "Kode referral tidak valid.");

function socialUrl(hosts: string[], optional = false): z.ZodType<string> {
  let schema: z.ZodType<string> = z.string().trim().max(500).refine((value) => {
    try {
      const url = new URL(value);
      return url.protocol === "https:" && hosts.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
    } catch { return false; }
  }, "Link sosial media harus HTTPS dan sesuai platform.");
  if (optional) schema = schema.or(z.literal(""));
  return schema;
}

export const creatorApplicationSchema = z.object({
  full_name: z.string().trim().min(2, "Nama minimal 2 karakter.").max(80),
  tiktok_name: z.string().trim().min(2, "Nama TikTok minimal 2 karakter.").max(80),
  tiktok_url: socialUrl(["tiktok.com"]),
  instagram_url: socialUrl(["instagram.com"], true),
  youtube_url: socialUrl(["youtube.com", "youtu.be"], true),
});

export const withdrawalSchema = z.object({
  amount: z.number().int().min(REFERRAL_MIN_WITHDRAWAL).max(100_000_000),
  method: z.enum(["bank", "dana", "gopay", "ovo", "shopeepay"]),
  destination_name: z.string().trim().min(2).max(80),
  destination_number: z.string().trim().regex(/^[0-9+ -]{6,30}$/, "Nomor tujuan tidak valid."),
  bank_name: z.string().trim().max(50).default(""),
}).superRefine((value, ctx) => {
  if (value.method === "bank" && value.bank_name.length < 2) ctx.addIssue({ code: "custom", path: ["bank_name"], message: "Nama bank wajib diisi." });
});

export function referralRewardFor(status: string) {
  return status === "approved" ? REFERRAL_CREATOR_REWARD : REFERRAL_MEMBER_REWARD;
}
