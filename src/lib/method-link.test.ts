import { describe, expect, it } from "vitest";
import { decodeMethodLink, encodeMethodLink, isValidMethodLink } from "./method-link";

describe("method-link encoding and validation", () => {
  it("validates only https URLs", () => {
    expect(isValidMethodLink("https://drive.google.com/file/d/abc/view")).toBe(true);
    expect(isValidMethodLink("http://example.com")).toBe(false);
    expect(isValidMethodLink("javascript:alert(1)")).toBe(false);
    expect(isValidMethodLink("")).toBe(false);
  });

  it("round-trips link + notes cleanly", () => {
    const encoded = encodeMethodLink("https://t.me/xensyisme_method", "Password ZIP: 1234\nBaca dulu.");
    expect(decodeMethodLink(encoded)).toEqual({
      link_url: "https://t.me/xensyisme_method",
      description: "Password ZIP: 1234\nBaca dulu.",
    });
  });

  it("handles link-only and legacy plain descriptions", () => {
    expect(decodeMethodLink(encodeMethodLink("https://notion.so/xenn", ""))).toEqual({
      link_url: "https://notion.so/xenn",
      description: "",
    });
    expect(decodeMethodLink("Catatan lama tanpa link")).toEqual({
      link_url: "",
      description: "Catatan lama tanpa link",
    });
  });
});
