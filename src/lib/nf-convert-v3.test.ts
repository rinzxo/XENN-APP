import { describe, expect, it } from "vitest";
import { normalizeNfV3Result, parseNetscapeCookies } from "./nf-convert-v3";

describe("nf-convert-v3 helpers", () => {
  it("parses Netscape cookie text including #HttpOnly_ lines", () => {
    const sample = [
      "# Netscape HTTP Cookie File",
      ".netflix.com\tTRUE\t/\tTRUE\t1999999999\tNetflixId\tv%3D2%26abc",
      "#HttpOnly_.netflix.com\tTRUE\t/\tTRUE\t1999999999\tSecureNetflixId\tv%3D2%26xyz",
      "invalid-line",
    ].join("\n");
    expect(parseNetscapeCookies(sample)).toBe("NetflixId=v%3D2%26abc; SecureNetflixId=v%3D2%26xyz");
  });

  it("normalizes token and pc/android/tv links and rejects non-netflix URLs", () => {
    const res = normalizeNfV3Result({
      token: "TOK123",
      links: {
        pc: "https://www.netflix.com/?nftoken=TOK123",
        android: "https://evil.com/phish",
      },
    });
    expect(res.token).toBe("TOK123");
    expect(res.links.pc).toBe("https://www.netflix.com/?nftoken=TOK123");
    expect(res.links.android).toBe("https://netflix.com/unsupported?nftoken=TOK123");
    expect(res.links.tv).toBe("https://netflix.com/tv2?nftoken=TOK123");
  });
});
