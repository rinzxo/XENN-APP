import { describe, expect, it } from "vitest";
import { parseBulkStockLinks, stockItemsSchema, stockLinkSchema, stockTypeSchema } from "./stock-rules";

describe("stok link", () => {
  it("menerima Email Password, Cookies, dan Link", () => {
    expect(["email_password", "cookies", "link"].map((type) => stockTypeSchema.parse(type))).toEqual(["email_password", "cookies", "link"]);
  });
  it("hanya menerima link HTTPS, bukan kode yang dapat dijalankan", () => {
    expect(stockLinkSchema.parse("https://example.com/access?id=123")).toBe("https://example.com/access?id=123");
    expect(stockLinkSchema.safeParse("javascript:alert(1)").success).toBe(false);
    expect(stockLinkSchema.safeParse("https://user:password@example.com").success).toBe(false);
  });
});

describe("stok bulk", () => {
  it("membaca banyak link satu per baris dan mengabaikan baris kosong", () => {
    const text = " https://example.com/akses-1 \r\n\r\nhttps://example.com/akses-2?id=2\n";
    const items = parseBulkStockLinks(text).map((link) => ({ link }));
    expect(stockItemsSchema.parse(items)).toEqual([
      { link: "https://example.com/akses-1" },
      { link: "https://example.com/akses-2?id=2" },
    ]);
  });
  it("menerima lebih dari 200 stok sampai batas 1.000", () => {
    const items = Array.from({ length: 201 }, (_, index) => ({ email: `akun${index}@example.com`, password: "rahasia" }));
    expect(stockItemsSchema.parse(items)).toHaveLength(201);
    expect(stockItemsSchema.safeParse([...items, ...Array.from({ length: 800 }, () => items[0])]).success).toBe(false);
  });
});