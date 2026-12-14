import { z } from "zod";

export const MINIMUM_TOTAL = 1000;
export const MAXIMUM_TOTAL = 1_000_000;
export const unitPriceSchema = z.number().int().min(1).max(100_000_000);
export function minimumQuantity(price: number) {
  return Math.ceil(MINIMUM_TOTAL / price);
}
export function purchaseTotal(price: number, quantity: number) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || !Number.isSafeInteger(price) || price < 1) throw new Error("INVALID_QUANTITY");
  const total = price * quantity;
  if (total < MINIMUM_TOTAL) throw new Error("MINIMUM_TOTAL");
  if (total > MAXIMUM_TOTAL) throw new Error("TOTAL_TOO_LARGE");
  return total;
}
export type DeliveredAccount = { email: string | null; password: string | null; cookies: string | null; link?: string | null; notes: string };
export function accountsTxt(accounts: DeliveredAccount[]) {
  return accounts.map((a, i) => {
    const lines = [`Akun ${i + 1}`];
    if (a.email || a.password) lines.push(`${a.email || ""}|${a.password || ""}`);
    if (a.cookies) lines.push(`Cookies: ${a.cookies}`);
    if (a.link) lines.push(`Link: ${a.link}`);
    if (a.notes) lines.push(`Catatan: ${a.notes}`);
    return lines.join("\r\n");
  }).join("\r\n\r\n") + "\r\n";
}