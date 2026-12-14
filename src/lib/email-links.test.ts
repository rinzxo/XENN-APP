// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { emailLink, prepareEmail } from "./email-links";

describe("email navigation", () => {
  it("preserves Alight Creative sign-in parameters", () => {
    const url = "https://alight-creative.firebaseapp.com/__/auth/action?mode=signIn&oobCode=example&continueUrl=https%3A%2F%2Falightcreative.com";
    expect(emailLink(url)).toBe(url);
    const result = prepareEmail(`<a href="${url.replaceAll("&", "&amp;")}">Login ke Alight Creative</a>`);
    expect(result.links).toEqual([{ url, label: "Login ke Alight Creative" }]);
    expect(result.html).toContain('target="_blank"');
  });
  it("rejects executable, credential and local destinations", () => {
    for (const url of ["javascript:alert(1)", "intent://example", "http://example.com", "https://u:p@example.com", "https://127.0.0.1", "https://[::1]", "https://localhost", "https://x.local", "https://x.internal", "https://example.com:444", "https://example.com/" + "a".repeat(16384)]) expect(emailLink(url)).toBeNull();
  });
  it("removes unsafe anchors, base redirects and tracking pings", () => {
    const result = prepareEmail('<base href="https://evil.test"><meta http-equiv="refresh" content="0;url=https://evil.test"><a href="javascript:alert(1)">Bad</a><a href="https://example.com/login" target="_top" ping="https://evil.test">Login</a>');
    expect(result.links).toEqual([{ url: "https://example.com/login", label: "Login" }]);
    expect(result.html).not.toContain('href="javascript:');
    expect(result.html).not.toContain("<base");
    expect(result.html).not.toContain("http-equiv");
    expect(result.html).not.toContain('target="_top"');
    expect(result.html).not.toContain('ping=');
  });
});