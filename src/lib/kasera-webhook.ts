function equalHex(a: string, b: string) {
  if (!/^[a-f0-9]{64}$/i.test(a) || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyKaseraWebhookSignature(rawBody: string, header: string | null, secret: string, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!header || !secret) return false;
  const parts = header.split(",").map((part) => part.trim());
  const timestampPart = parts.find((part) => /^t=\d+$/.test(part));
  if (!timestampPart) return false;
  const timestamp = Number(timestampPart.slice(2));
  if (!Number.isFinite(timestamp) || Math.abs(nowSeconds - timestamp) > 300) return false;
  const signatures = parts.filter((part) => /^v1=[a-f0-9]{64}$/i.test(part)).map((part) => part.slice(3));
  if (!signatures.length) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const expectedBuffer = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${rawBody}`));
  const expected = [...new Uint8Array(expectedBuffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  return signatures.some((signature) => equalHex(signature, expected));
}
