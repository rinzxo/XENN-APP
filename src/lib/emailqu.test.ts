import { describe, expect, it } from "vitest";
import { mapQuMail, parseEmailquAddress, parseOutlookCombo } from "./emailqu";

describe("emailqu", () => {
  it("reads the user's example address", () => {
    expect(parseEmailquAddress("daringravenws58@meflo.site")).toBe("daringravenws58@meflo.site");
  });
  it("reads an address from an emailqu link", () => {
    expect(parseEmailquAddress("https://emailqu.com/?email=Daringravenws58@meflo.site")).toBe("daringravenws58@meflo.site");
  });
  it("rejects links from other sites", () => {
    expect(parseEmailquAddress("https://evil.com/?email=a@b.com")).toBeNull();
  });
  it("accepts an Outlook combo and rejects incomplete ones", () => {
    expect(parseOutlookCombo("user@outlook.com|password123|M.C510_token$$")).not.toBeNull();
    expect(parseOutlookCombo("user@outlook.com|password123")).toBeNull();
  });
  it("finds the code in a mail", () => {
    expect(mapQuMail({ id: 1, from: "a@b.com", subject: "Kode verifikasi 482913", body_text: "x", body_html: "", received_at: "2026-11-09T15:39:16Z" }, 0).codes).toEqual(["482913"]);
  });
});
