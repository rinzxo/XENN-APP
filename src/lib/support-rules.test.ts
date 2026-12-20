import { describe, expect, it } from "vitest";
import { needsAdminHelp, publicSupportContacts, telegramUsername } from "./support-rules";
describe("CS Telegram", () => {
  it("accepts Telegram usernames and rejects unrelated links", () => {
    expect(telegramUsername.parse("https://t.me/xensyisme")).toBe("xensyisme");
    expect(telegramUsername.safeParse("https://example.com/admin").success).toBe(false);
  });
  it("numbers only active contacts CS 1, CS 2 in order", () => {
    const contacts = publicSupportContacts([
      { id: "00000000-0000-4000-8000-000000000001", username: "admin_one", active: true },
      { id: "00000000-0000-4000-8000-000000000002", username: "admin_off", active: false },
      { id: "00000000-0000-4000-8000-000000000003", username: "admin_two", active: true },
    ]);
    expect(contacts.map((c) => [c.label, c.url])).toEqual([
      ["CS 1", "https://t.me/admin_one"],
      ["CS 2", "https://t.me/admin_two"],
    ]);
  });
});
describe("kendala langsung ke CS Admin", () => {
  it.each([
    "sudah bayar tapi belum masuk",
    "kode akses tidak valid",
    "akun bermasalah",
    "gagal bayar QRIS",
    "ga bisa login",
  ])("routes %s to CS", (text) => expect(needsAdminHelp(text)).toBe(true));
  it.each([
    "cara beli dan join reseller?",
    "cara langganan",
    "harga paket 1 tahun",
    "bagaimana cara beli?",
  ])("keeps %s with AI", (text) => expect(needsAdminHelp(text)).toBe(false));
});
