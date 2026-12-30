/**
 * Helpers for Cookie Convert V3 (Netscape parser + NFToken link normalizer).
 * Never persists cookies or tokens.
 */

export type NfV3Links = {
  pc: string | null;
  android: string | null;
  tv: string | null;
};

export type NfV3Result = {
  token: string | null;
  links: NfV3Links;
};

/** Parses Netscape HTTP Cookie File format (tab-separated, handles #HttpOnly_ prefix) into `name=value; ...`. */
export function parseNetscapeCookies(raw: string): string {
  const pairs = new Map<string, string>();
  for (const rawLine of raw.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (!line) continue;
    if (line.startsWith("#HttpOnly_")) {
      line = line.slice("#HttpOnly_".length);
    } else if (line.startsWith("#")) {
      continue;
    }
    const cols = line.split("\t");
    if (cols.length < 7) continue;
    const name = cols[5]?.trim() || "";
    const value = cols.slice(6).join("\t").trim();
    if (!name || !value) continue;
    pairs.set(name, value);
  }
  return [...pairs.entries()].map(([k, v]) => `${k}=${v}`).join("; ");
}

function safeNetflixUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    const host = u.hostname.toLowerCase();
    if (u.protocol === "https:" && (host === "netflix.com" || host.endsWith(".netflix.com"))) {
      return u.href;
    }
  } catch {
    // ignore invalid URL
  }
  return null;
}

export function normalizeNfV3Result(payload: unknown): NfV3Result {
  const obj = (payload && typeof payload === "object" ? payload : {}) as Record<string, unknown>;
  const token = typeof obj["token"] === "string" && obj["token"].trim() ? obj["token"].trim() : null;
  const rawLinks = (obj["links"] && typeof obj["links"] === "object" ? obj["links"] : {}) as Record<string, unknown>;
  const fallbackUrl = safeNetflixUrl(obj["url"]);

  const pc =
    safeNetflixUrl(rawLinks["pc"]) ??
    (token ? `https://netflix.com/?nftoken=${encodeURIComponent(token)}` : fallbackUrl);
  const android =
    safeNetflixUrl(rawLinks["android"]) ??
    (token ? `https://netflix.com/unsupported?nftoken=${encodeURIComponent(token)}` : fallbackUrl);
  const tv =
    safeNetflixUrl(rawLinks["tv"]) ??
    (token ? `https://netflix.com/tv2?nftoken=${encodeURIComponent(token)}` : fallbackUrl);

  return { token, links: { pc, android, tv } };
}
