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

/**
 * Splits bulk cookie input into individual cookie payloads.
 * Uses `---` separator lines when present (for multi-line JSON/Netscape cookies),
 * otherwise treats each non-empty line as one cookie stock item.
 */
export function parseBulkStockCookies(value: string): string[] {
  const normalized = value.replace(/\r\n/g, "\n");
  if (/^\s*---\s*$/m.test(normalized)) {
    return normalized
      .split(/^\s*---\s*$/m)
      .map((chunk) => chunk.trim())
      .filter(Boolean);
  }
  return normalized
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}

/** In-stock products rise to the top while preserving display_order and created_at within each group. */
export function sortCatalogByStock<
  T extends { in_stock: boolean; display_order?: number | null; created_at?: string | null },
>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => {
    if (a.in_stock !== b.in_stock) return a.in_stock ? -1 : 1;
    const orderDiff = (a.display_order ?? 0) - (b.display_order ?? 0);
    if (orderDiff !== 0) return orderDiff;
    return String(a.created_at ?? "").localeCompare(String(b.created_at ?? ""));
  });
}