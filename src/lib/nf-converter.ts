export const NF_CONVERTER_URL = "https://cknetflix.vercel.app/api/check";

export function converterRequest(content: string) {
  return { content: content.trim(), mode: "tokenonly" };
}

export function readConverterToken(data: unknown): string {
  if (!data || typeof data !== "object" || !("status" in data) || data.status !== "success") {
    throw new Error("Konversi gagal. Cookie mungkin tidak valid atau sudah kedaluwarsa.");
  }
  if (!("token" in data) || typeof data.token !== "string" || !data.token.trim()) {
    throw new Error("Layanan tidak mengembalikan token. Coba lagi nanti.");
  }
  return data.token.trim();
}

export function netflixLoginUrl(token: string): string | undefined {
  try {
    const url = new URL(token);
    if (url.protocol === "https:" && (url.hostname === "netflix.com" || url.hostname.endsWith(".netflix.com"))) {
      return url.href;
    }
  } catch {
    // Plain tokens can be copied, but must never become arbitrary clickable URLs.
  }
  return undefined;
}