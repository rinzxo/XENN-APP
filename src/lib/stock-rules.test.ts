import { describe, expect, it } from "vitest";
import { parseBulkStockCookies, parseBulkStockLinks, sortCatalogByStock, stockItemsSchema, stockLinkSchema, stockTypeSchema } from "./stock-rules";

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
  it("membaca bulk cookies satu per baris maupun blok multi-baris dipisah ---", () => {
    expect(parseBulkStockCookies("a=1; b=2\n\nc=3; d=4\n")).toEqual(["a=1; b=2", "c=3; d=4"]);
    const multi = '[\n  {"name":"a","value":"1"}\n]\n---\n[\n  {"name":"b","value":"2"}\n]\n';
    expect(parseBulkStockCookies(multi)).toEqual([
      '[\n  {"name":"a","value":"1"}\n]',
      '[\n  {"name":"b","value":"2"}\n]',
    ]);
  });
  it("menerima lebih dari 200 stok sampai batas 1.000", () => {
    const items = Array.from({ length: 201 }, (_, index) => ({ email: `akun${index}@example.com`, password: "rahasia" }));
    expect(stockItemsSchema.parse(items)).toHaveLength(201);
    expect(stockItemsSchema.safeParse([...items, ...Array.from({ length: 800 }, () => items[0])]).success).toBe(false);
  });
});

describe("sortCatalogByStock", () => {
  it("memindahkan produk berstok ke atas sambil menjaga display_order dan created_at", () => {
    const input = [
      { id: "empty-1", in_stock: false, display_order: 1, created_at: "2026-01-01T00:00:00Z" },
      { id: "stock-2", in_stock: true, display_order: 3, created_at: "2026-01-02T00:00:00Z" },
      { id: "empty-2", in_stock: false, display_order: 2, created_at: "2026-01-01T00:00:00Z" },
      { id: "stock-1b", in_stock: true, display_order: 2, created_at: "2026-01-03T00:00:00Z" },
      { id: "stock-1a", in_stock: true, display_order: 2, created_at: "2026-01-01T00:00:00Z" },
    ];
    const sorted = sortCatalogByStock(input);
    expect(sorted.map((item) => item.id)).toEqual(["stock-1a", "stock-1b", "stock-2", "empty-1", "empty-2"]);
    expect(input.map((item) => item.id)).toEqual(["empty-1", "stock-2", "empty-2", "stock-1b", "stock-1a"]);
  });

  it("menangani array kosong dan display_order null", () => {
    expect(sortCatalogByStock([])).toEqual([]);
    const items = [
      { id: "out-null", in_stock: false, display_order: null, created_at: "2026-01-01T00:00:00Z" },
      { id: "in-high", in_stock: true, display_order: 5, created_at: "2026-01-01T00:00:00Z" },
      { id: "in-null", in_stock: true, display_order: null, created_at: "2026-01-01T00:00:00Z" },
    ];
    expect(sortCatalogByStock(items).map((item) => item.id)).toEqual(["in-null", "in-high", "out-null"]);
  });
});