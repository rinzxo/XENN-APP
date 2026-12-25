import { describe, expect, it } from "vitest";
import { buildJaspayAccountOptions, extractJaspayLinks, formatJaspayAccountCopy, supportsOwnJaspayAccount } from "./jaspay-account-options";

const base = { supportsMode: true, accounts: [], password: "", hasPassword: true };
describe("Jaspay account selection", () => {
  it("requires choosing a mode before checkout", () => {
    expect(() => buildJaspayAccountOptions({ ...base, mode: null })).toThrow();
  });
  it("sends own email and password as provider accounts, never a new-account password", () => {
    expect(buildJaspayAccountOptions({ ...base, mode: "sendiri", password: "unused", accounts: [{ email: "buyer@example.com", password: "OwnPass123!" }] })).toEqual({ mode: "sendiri", accounts: ["buyer@example.com:OwnPass123!"] });
    expect(() => buildJaspayAccountOptions({ ...base, mode: "sendiri", accounts: [{ email: "buyer@example.com", password: "" }] })).toThrow();
  });
  it("sends only the chosen password for new accounts", () => {
    expect(buildJaspayAccountOptions({ ...base, mode: "baru", password: "NewPass123!", accounts: [{ email: "unused@example.com", password: "unused" }] })).toEqual({ mode: "baru", password: "NewPass123!" });
    expect(() => buildJaspayAccountOptions({ ...base, mode: "baru" })).toThrow();
  });
  it("offers own accounts only when the live provider declares both modes", () => {
    expect(supportsOwnJaspayAccount({ mode: { pilihan: ["sendiri", "baru", "perpanjang"] } })).toBe(true);
    expect(supportsOwnJaspayAccount({ password: { opsional: true } })).toBe(false);
  });
  it("extracts Pipopay, Gomail, and pipe-delimited links from Jaspay GetLink results", () => {
    const acc = {
      index: 0,
      status: "success",
      email: "carmellafunk2281@nagapasa.biz.id",
      password: "Robby191204.",
      link_pipopay: "https://cashier-my4a.pipopay.com/obj/pipo-checkout?app_id=348188",
      link_gomail: "https://gomail.id/carmellafunk2281@nagapasa.biz.id",
      qr: "https://example.com/should-skip-qr.png",
    };
    const links = extractJaspayLinks(acc);
    expect(links).toEqual([
      { label: "Link Pipopay", url: "https://cashier-my4a.pipopay.com/obj/pipo-checkout?app_id=348188" },
      { label: "Link Gomail", url: "https://gomail.id/carmellafunk2281@nagapasa.biz.id" },
    ]);
    expect(formatJaspayAccountCopy(acc, links)).toBe(
      "carmellafunk2281@nagapasa.biz.id|Robby191204.|https://cashier-my4a.pipopay.com/obj/pipo-checkout?app_id=348188|https://gomail.id/carmellafunk2281@nagapasa.biz.id",
    );
  });
  it("extracts links embedded in a single pipe-separated string", () => {
    const links = extractJaspayLinks({
      raw: "user@mail.id|Pass123|https://cashier-my4a.pipopay.com/pay|https://gomail.id/user@mail.id",
    });
    expect(links.map((l) => l.url)).toEqual([
      "https://cashier-my4a.pipopay.com/pay",
      "https://gomail.id/user@mail.id",
    ]);
  });
});