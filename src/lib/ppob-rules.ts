import { z } from 'zod';
import { ppobImage } from './ppob-images';

export const ppobCategory = z.enum(['pulsa', 'kuota', 'game', 'ppob']);
export type PpobCategory = z.infer<typeof ppobCategory>;
export function sellingPrice(cost: number) {
  if (!Number.isSafeInteger(cost) || cost <= 0) throw new Error('Harga produk tidak valid.');
  return cost + Math.max(1000, Math.ceil(cost * 0.03 / 100) * 100);
}
export function categoryFor(kategori: string): PpobCategory | null {
  const k = kategori.toLowerCase();
  if (k === 'pulsa' || k === 'masa aktif' || k === 'telepon') return 'pulsa';
  if (k === 'data' || k === 'aktivasi') return 'kuota';
  if (k === 'game') return 'game';
  if (k === 'e-money' || k === 'pln' || k === 'pln promo' || k === 'hiburan') return 'ppob';
  return null; // postpaid bills/bank transfers need extra checks and are not sold
}
/** Stable positive 31-bit id from a string (FNV-1a). */
export function stableId(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return ((h >>> 0) % 2147483646) + 1;
}
export const providerCatalogSchema = z.object({
  data: z.array(z.object({ kode_produk: z.string(), nama_produk: z.string(), kategori: z.string(), operator: z.string(), harga_jual: z.union([z.string(), z.number()]), is_active: z.boolean() })),
});
export type ProviderCatalog = z.infer<typeof providerCatalogSchema>;
export type CatalogProduct = { code: string; name: string; cost: number; gameId: number; gameName: string; category: PpobCategory };
export function products(catalog: ProviderCatalog): CatalogProduct[] {
  const out: CatalogProduct[] = [];
  for (const p of catalog.data) {
    const category = categoryFor(p.kategori.trim());
    const cost = Math.ceil(Number(p.harga_jual));
    if (!p.is_active || !category || !Number.isSafeInteger(cost) || cost <= 0) continue;
    const gameName = p.operator.trim() || p.kategori.trim();
    out.push({ code: p.kode_produk, name: p.nama_produk, cost, gameId: stableId(`${category}:${gameName}`), gameName, category });
  }
  return out;
}
export function needsServer(gameName: string) { return /mobile legends|magic chess/i.test(gameName); }
export function publicCatalog(catalog: ProviderCatalog) {
  const games = new Map<number, { id: number; name: string; image: string; category: PpobCategory; targetType: string; denoms: { id: number; name: string; price: number }[]; servers: { code: string; name: string }[] }>();
  for (const p of products(catalog)) {
    let g = games.get(p.gameId);
    if (!g) { g = { id: p.gameId, name: p.gameName, image: ppobImage(p.gameName), category: p.category, targetType: needsServer(p.gameName) ? 'server' : '', denoms: [], servers: [] }; games.set(p.gameId, g); }
    g.denoms.push({ id: stableId(p.code), name: p.name, price: sellingPrice(p.cost) });
  }
  for (const g of games.values()) g.denoms.sort((x, y) => x.price - y.price);
  return [...games.values()].sort((a, b) => a.name.localeCompare(b.name));
}
export const createPpobSchema = z.object({
  payment_method: z.enum(['qris', 'balance']).default('qris'), action: z.literal('create'), request_id: z.string().uuid(), game_id: z.number().int().positive(), denom_id: z.number().int().positive(),
  target_id: z.string().trim().min(3).max(80).regex(/^[a-zA-Z0-9@._+\-]+$/), server_id: z.string().max(10).regex(/^[0-9]*$/).default(''),
});
/** Auto-refund paid PPOB/Jaspay orders stuck in processing past 20 minutes. */
export const PROCESSING_STALE_REFUND_MS = 20 * 60 * 1000;

export function isStaleProcessing(startedAt: string | null | undefined, nowMs = Date.now()): boolean {
  if (!startedAt) return false;
  const startedMs = Date.parse(startedAt);
  if (!Number.isFinite(startedMs)) return false;
  return nowMs - startedMs >= PROCESSING_STALE_REFUND_MS;
}

/** Only provider-confirmed terminal failures can credit the wallet. */
export function providerOutcome(result: { status: string; rc?: string | undefined }, submission: boolean): 'failed' | 'success' | 'processing' {
  if (result.status === 'sukses') return 'success';
  if (result.status === 'error' && (submission ? Boolean(result.rc && !['05', '99'].includes(result.rc)) : result.rc === '02')) return 'failed';
  return 'processing';
}
