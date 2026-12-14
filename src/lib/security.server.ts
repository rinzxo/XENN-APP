// Server-only crypto helpers: hashing, random tokens, AES-GCM for stock secrets.
const enc = new TextEncoder();
const dec = new TextDecoder();

function b64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}
function unb64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function sha256Hex(input: string): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", enc.encode(input));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function secretKeyMaterial(): string {
  const k = process.env["STOCK_ENCRYPTION_KEY"];
  if (!k) throw new Error("STOCK_ENCRYPTION_KEY missing");
  return k;
}

export async function pepperHash(input: string): Promise<string> {
  return sha256Hex(`${secretKeyMaterial()}::${input}`);
}

export function randomToken(bytes = 32): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return b64(a).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const ALPHA = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O/1/I
export function randomChars(n: number): string {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return [...a].map((x) => ALPHA[x % 32]!).join("");
}

/** Access code like XENSY-7KQ2-VP9M-ISX4 (60 bits of entropy). */
export function generateAccessCode(): string {
  return `XENSY-${randomChars(4)}-${randomChars(4)}-${randomChars(4)}`;
}
export function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, "");
}
export function maskCode(code: string): string {
  const p = code.split("-");
  if (p.length !== 4) return "XENSY-••••";
  return `${p[0]}-${p[1]}-••••-••${(p[3] ?? "").slice(-2)}`;
}
export function generateRecoveryCode(): string {
  return `REC-${randomChars(5)}-${randomChars(5)}-${randomChars(5)}`;
}

let cachedKey: CryptoKey | null = null;
async function aesKey(): Promise<CryptoKey> {
  if (cachedKey) return cachedKey;
  const raw = await crypto.subtle.digest("SHA-256", enc.encode(secretKeyMaterial()));
  cachedKey = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
  return cachedKey;
}

export async function encryptText(plain: string): Promise<string> {
  const iv = new Uint8Array(12);
  crypto.getRandomValues(iv);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(), enc.encode(plain));
  return `v1.${b64(iv)}.${b64(new Uint8Array(ct))}`;
}

export async function decryptText(payload: string | null | undefined): Promise<string | null> {
  if (!payload) return null;
  const [v, ivs, cts] = payload.split(".");
  if (v !== "v1" || !ivs || !cts) return null;
  const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(ivs) as BufferSource }, await aesKey(), unb64(cts) as BufferSource);
  return dec.decode(pt);
}

export function isSafeHttpUrl(u: string): boolean {
  try {
    const url = new URL(u);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

export function isSafeImageRef(u: string): boolean {
  if (!u) return true;
  if (u.startsWith("/api/public/media/")) return true;
  return isSafeHttpUrl(u);
}
