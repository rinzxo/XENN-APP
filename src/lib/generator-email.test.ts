import { describe, expect, it } from "vitest";
import { extractCodes, parseAccessLink, parseInbox } from "./generator-email";

describe("generator email", () => {
  it("reads the user's example access link", () => {
    expect(parseAccessLink("https://generator.email/pjcatteeuw@quicksend17.click")).toEqual({ user: "pjcatteeuw", domain: "quicksend17.click" });
  });
  it("rejects links from other sites", () => {
    expect(parseAccessLink("https://evil.com/a@b.com")).toBeNull();
  });
  it("finds the verification code", () => {
    expect(extractCodes("Kode kamu: 482913")).toEqual(["482913"]);
  });
  it("parses an inbox list", () => {
    const html = `<div onclick="loadInboxClientSide('d.click/u/9dd43897ecb479bdbf2df220808c8707')" class="g8r list-group-item"><div class="g8r from_div_45g45gg">a@b.com</div><div class="g8r subj_div_45g45gg">Kode 1</div><div class="g8r time_div_45g45gg">2026-11-09</div></div>`;
    expect(parseInbox(html).messages[0]?.id).toBe("9dd43897ecb479bdbf2df220808c8707");
  });
});
