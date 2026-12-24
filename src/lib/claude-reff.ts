/**
 * Validation helpers for the Muse -> Xensyisme Claude referral webhook.
 */

const ALLOWED_HOSTS = new Set(["claude.ai", "www.claude.ai"]);

/** Accepts only HTTPS links pointing to claude.ai (prevents phishing/executable URLs). */
export function parseClaudeReferralUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "https:") return null;
    if (!ALLOWED_HOSTS.has(u.hostname.toLowerCase())) return null;
    if (!u.pathname || u.pathname === "/") return null;
    return u.href;
  } catch {
    return null;
  }
}

/** Constant-time secret check for X-Webhook-Secret. */
export function verifyWebhookSecret(provided: string | null | undefined, expected: string | null | undefined): boolean {
  const a = (provided || "").trim();
  const b = (expected || "").trim();
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function normalizeFoundAt(raw: unknown): string {
  if (typeof raw === "string" && raw.trim()) {
    const ms = Date.parse(raw.trim());
    if (Number.isFinite(ms)) return new Date(ms).toISOString();
  }
  return new Date().toISOString();
}
