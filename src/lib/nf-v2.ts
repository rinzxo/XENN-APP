export const NF_V2_ORIGIN = "https://nftoken.comdev.cyou";
// Public widget key from the owner's network log; never a CAPTCHA solution.
export const NF_V2_SITEKEY = "26283c72-d426-4f4a-9d68-0bf4ba6c2d8c";
export type NfCountry = { country_code: string; country_name: string; count: number };

export function readCountries(value: unknown): NfCountry[] {
  if (!value || typeof value !== "object") return [];
  const data = (value as Record<string, unknown>)["data"];
  if (!data || typeof data !== "object") return [];
  const countries = (data as Record<string, unknown>)["countries"];
  if (!Array.isArray(countries)) return [];
  return countries.flatMap((item: unknown) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    return typeof row["country_code"] === "string" && /^[A-Z]{2}$/.test(row["country_code"]) && typeof row["country_name"] === "string" && typeof row["count"] === "number" && Number.isFinite(row["count"]) && row["count"] >= 0
      ? [{ country_code: row["country_code"], country_name: row["country_name"].slice(0, 100), count: Math.floor(row["count"]) }] : [];
  }).slice(0, 250);
}

function safeNetflixUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && /(^|\.)netflix\.com$/.test(url.hostname) && url.searchParams.has("nftoken") ? url.toString() : null;
  } catch { return null; }
}

/** Whitelist output fields only. Never return account records, cookies or grace tokens. */
export function readGeneratedLinks(text: string) {
  const events: unknown[] = [];
  try { events.push(JSON.parse(text)); } catch {
    for (const block of text.split(/\r?\n\r?\n/)) {
      const payload = block.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
      if (!payload || payload === "[DONE]") continue;
      try { events.push(JSON.parse(payload)); } catch { /* Ignore incomplete/non-JSON events. */ }
    }
  }
  function visit(value: unknown, depth = 0): { pc: string; android: string; tv: string } | null {
    if (!value || typeof value !== "object" || depth > 5) return null;
    if (Array.isArray(value)) {
      for (const item of value) { const result = visit(item, depth + 1); if (result) return result; }
      return null;
    }
    const row = value as Record<string, unknown>;
    if (row["success"] === false || row["type"] === "grace" || row["type"] === "error") return null;
    let token: string | null = null;
    for (const key of ["token", "nftoken"]) {
      const candidate = row[key];
      if (typeof candidate === "string" && candidate.length > 0 && candidate.length <= 16000 && !/\s/.test(candidate)) token = candidate;
    }
    for (const key of ["url", "pc", "android", "tv"]) {
      const url = safeNetflixUrl(row[key]);
      if (url) token = new URL(url).searchParams.get("nftoken");
    }
    if (token) {
      const encoded = encodeURIComponent(token);
      return { pc: `https://netflix.com/?nftoken=${encoded}`, android: `https://netflix.com/unsupported?nftoken=${encoded}`, tv: `https://netflix.com/tv2?nftoken=${encoded}` };
    }
    for (const key of ["links", "data", "result", "results", "tokens"]) {
      const result = visit(row[key], depth + 1); if (result) return result;
    }
    return null;
  }
  for (const event of events) { const result = visit(event); if (result) return result; }
  return null;
}