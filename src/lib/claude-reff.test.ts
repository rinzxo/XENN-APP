import { describe, expect, it } from "vitest";
import { normalizeFoundAt, parseClaudeReferralUrl, verifyWebhookSecret } from "./claude-reff";

describe("claude-reff helpers", () => {
  it("accepts valid HTTPS claude.ai referral links", () => {
    expect(parseClaudeReferralUrl("https://claude.ai/referral/abc123")).toBe("https://claude.ai/referral/abc123");
    expect(parseClaudeReferralUrl("  https://www.claude.ai/invite/xyz  ")).toBe("https://www.claude.ai/invite/xyz");
  });

  it("rejects non-claude hosts, non-https, root-only, or invalid URLs", () => {
    expect(parseClaudeReferralUrl("http://claude.ai/referral/abc")).toBeNull();
    expect(parseClaudeReferralUrl("https://evil.com/claude.ai/referral/abc")).toBeNull();
    expect(parseClaudeReferralUrl("https://claude.ai/")).toBeNull();
    expect(parseClaudeReferralUrl("javascript:alert(1)")).toBeNull();
    expect(parseClaudeReferralUrl("")).toBeNull();
  });

  it("verifies webhook secret in constant time", () => {
    expect(verifyWebhookSecret("my-secret-123", "my-secret-123")).toBe(true);
    expect(verifyWebhookSecret("my-secret-124", "my-secret-123")).toBe(false);
    expect(verifyWebhookSecret("", "my-secret-123")).toBe(false);
    expect(verifyWebhookSecret("my-secret-123", "")).toBe(false);
  });

  it("normalizes found_at timestamps with safe fallback", () => {
    expect(normalizeFoundAt("2026-12-24T05:00:00Z")).toBe("2026-12-24T05:00:00.000Z");
    const fallback = normalizeFoundAt("not-a-date");
    expect(Number.isFinite(Date.parse(fallback))).toBe(true);
  });
});
