import { describe, expect, it } from "vitest";
import { converterRequest, netflixLoginUrl, readConverterToken } from "./nf-converter";

describe("NF converter", () => {
  it("requests cookie-to-token only", () => {
    expect(converterRequest("  example-cookie  ")).toEqual({ content: "example-cookie", mode: "tokenonly" });
  });
  it("requires a successful token response", () => {
    expect(readConverterToken({ status: "success", token: " example-token " })).toBe("example-token");
    expect(() => readConverterToken({ status: "error", token: "example-token" })).toThrow();
    expect(() => readConverterToken({ status: "success" })).toThrow();
  });
  it("opens only HTTPS Netflix links", () => {
    expect(netflixLoginUrl("https://www.netflix.com/login?nftoken=example")).toBe("https://www.netflix.com/login?nftoken=example");
    for (const url of ["javascript:alert(1)", "https://netflix.com.evil.test/login", "http://netflix.com/login", "plain-token"]) {
      expect(netflixLoginUrl(url)).toBeUndefined();
    }
  });
});