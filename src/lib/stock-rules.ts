import { z } from "zod";

export const stockTypeSchema = z.enum(["email_password", "cookies", "link"]);
export const stockLinkSchema = z.string().trim().max(10000).refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}, "Link wajib menggunakan HTTPS yang valid.");
export const stockItemSchema = z.object({
  email: z.string().max(300).optional(),
  password: z.string().max(1000).optional(),
  cookies: z.string().max(500_000).optional(),
  link: z.string().max(10000).optional(),
  label: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
});

export const stockItemsSchema = z.array(stockItemSchema).min(1).max(1000);

export function parseBulkStockLinks(value: string): string[] {
  return value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
}