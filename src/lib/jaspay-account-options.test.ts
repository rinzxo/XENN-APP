import { describe, expect, it } from "vitest";
import { buildJaspayAccountOptions, supportsOwnJaspayAccount } from "./jaspay-account-options";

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
});