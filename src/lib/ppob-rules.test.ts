import { describe, expect, it } from 'vitest';
import { sellingPrice, categoryFor, createPpobSchema, providerOutcome, isStaleProcessing, PROCESSING_STALE_REFUND_MS } from './ppob-rules';
describe('PPOB prices and input', () => {
  it('adds minimum Rp1,000 to inexpensive products', () => { expect(sellingPrice(5000)).toBe(6000); });
  it('adds 3% rounded upward to Rp100', () => { expect(sellingPrice(77936)).toBe(80336); });
  it('maps provider categories and skips postpaid bills', () => {
    expect(categoryFor('Pulsa')).toBe('pulsa');
    expect(categoryFor('Data')).toBe('kuota');
    expect(categoryFor('Game')).toBe('game');
    expect(categoryFor('E-MONEY')).toBe('ppob');
    expect(categoryFor('Tagihan')).toBe(null);
  });
  it('rejects malformed destinations', () => {
    expect(createPpobSchema.safeParse({ action: 'create', request_id: 'c6fb2a96-1476-4434-a7b0-5a4102a5c2ab', game_id: 1, denom_id: 1, target_id: '<script>' }).success).toBe(false);
  });
});
describe("confirmed failure refund eligibility", () => {
  it("refunds a confirmed failed top up", () => expect(providerOutcome({ status: "error", rc: "02" }, false)).toBe("failed"));
  it("does not refund an ambiguous timeout", () => expect(providerOutcome({ status: "error", rc: "99" }, true)).toBe("processing"));
  it("does not refund a missing transaction reference", () => expect(providerOutcome({ status: "error", rc: "05" }, false)).toBe("processing"));
  it("never refunds successful purchases", () => expect(providerOutcome({ status: "sukses", rc: "00" }, false)).toBe("success"));
  it("allows reuse of Xensyisme balance for a purchase", () => expect(createPpobSchema.parse({ action: "create", request_id: "c6fb2a96-1476-4434-a7b0-5a4102a5c2ab", game_id: 1, denom_id: 1, target_id: "081234567890", payment_method: "balance" }).payment_method).toBe("balance"));
  it("flags orders stuck processing for 20+ minutes for auto-refund", () => {
    const now = Date.parse("2026-12-24T12:20:00.000Z");
    expect(isStaleProcessing("2026-12-24T12:00:00.000Z", now)).toBe(true);
    expect(isStaleProcessing("2026-12-24T12:00:01.000Z", now)).toBe(false);
    expect(isStaleProcessing(null, now)).toBe(false);
    expect(PROCESSING_STALE_REFUND_MS).toBe(1_200_000);
  });
});
