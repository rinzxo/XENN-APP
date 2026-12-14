import { describe, expect, it } from "vitest";
import { accountsTxt, minimumQuantity, purchaseTotal, unitPriceSchema } from "./purchase-rules";

describe("pembelian bulk", () => {
  it("mengirim link akses utuh dalam TXT", () => {
    expect(accountsTxt([{ email: null, password: null, cookies: null, link: "https://example.com/access?id=123", notes: "" }])).toBe("Akun 1\r\nLink: https://example.com/access?id=123\r\n");
  });
  it("allows Rp100 unit price", () => expect(unitPriceSchema.parse(100)).toBe(100));
  it("requires 10 units at Rp100", () => expect(minimumQuantity(100)).toBe(10));
  it("rejects totals below Rp1000", () => expect(() => purchaseTotal(100, 9)).toThrow("MINIMUM_TOTAL"));
  it("accepts exactly Rp1000", () => expect(purchaseTotal(100, 10)).toBe(1000));
  it("calculates 1 through 5 units", () => expect([1, 2, 3, 4, 5].map(q => purchaseTotal(1000, q))).toEqual([1000, 2000, 3000, 4000, 5000]));
  it("rejects fractional quantities", () => expect(() => purchaseTotal(1000, 1.5)).toThrow("INVALID_QUANTITY"));
  it("delivers each bulk account in TXT", () => {
    const txt = accountsTxt([
      { email: "testdoang@gmail.com", password: "akun1", cookies: null, notes: "" },
      { email: "testdoang2@gmail.com", password: "akun2", cookies: null, notes: "" },
    ]);
    expect(txt).toBe("Akun 1\r\ntestdoang@gmail.com|akun1\r\n\r\nAkun 2\r\ntestdoang2@gmail.com|akun2\r\n");
  });
});