// Pure helpers for the EmailQu tool (emailqu.com): address parsing, Outlook combo parsing, message mapping.
import { extractCodes } from "./generator-email";

export type QuMail = { id: string; from: string; subject: string; time: string; html: string; text: string; plain: boolean; codes: string[] };

const ADDRESS = /^([a-z0-9._+-]{1,64})@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i;

/** Accepts user@domain, or an emailqu.com link that contains the address. */
export function parseEmailquAddress(input: string): string | null {
  let value = input.trim();
  if (!value) return null;
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      if (!/(^|\.)emailqu\.com$/i.test(url.hostname)) return null;
      value = decodeURIComponent(`${url.pathname} ${url.search} ${url.hash}`);
    } catch {
      return null;
    }
    const found = value.match(/[a-z0-9._+-]{1,64}@[a-z0-9.-]{3,253}/i)?.[0];
    if (!found) return null;
    value = found;
  }
  const m = value.match(ADDRESS);
  if (!m) return null;
  return `${m[1]!.toLowerCase()}@${m[2]!.toLowerCase()}`;
}

/** Outlook combo is email|password|token(|client id). Only the shape is checked here. */
export function parseOutlookCombo(input: string): string | null {
  const value = input.trim();
  if (value.length < 20 || value.length > 4000 || /[\r\n]/.test(value)) return null;
  const parts = value.split("|");
  if (parts.length < 3 || parts.some((p) => !p.trim())) return null;
  const mail = (parts[0] ?? "").trim();
  if (!ADDRESS.test(mail)) return null;
  return value;
}

export function mailTime(value: unknown): string {
  const d = new Date(typeof value === "string" || typeof value === "number" ? value : NaN);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Jakarta" });
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");

export function mapQuMail(raw: unknown, index: number): QuMail {
  const r = (raw ?? {}) as Record<string, unknown>;
  const html = str(r["body_html"], 200_000);
  const text = str(r["body_text"], 50_000);
  const subject = str(r["subject"], 300);
  const hasHtml = html.trim().length > 0;
  const plainBody = text || html.replace(/<style[\s\S]*?<\/style>/gi, "").replace(/<[^>]+>/g, " ");
  return {
    id: String(r["id"] ?? index),
    from: str(r["from"], 300),
    subject,
    time: mailTime(r["received_at"]),
    html,
    text,
    plain: !hasHtml,
    codes: extractCodes(`${subject} ${plainBody.replace(/\s+/g, " ")}`),
  };
}

export function mapQuMails(list: unknown): QuMail[] {
  if (!Array.isArray(list)) return [];
  const at = (x: unknown) => new Date(String((x as Record<string, unknown> | null)?.["received_at"] ?? "")).getTime() || 0;
  return [...list].sort((a, b) => at(b) - at(a)).slice(0, 50).map(mapQuMail);
}
