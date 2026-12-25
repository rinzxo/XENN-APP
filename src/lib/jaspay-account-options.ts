export type AccountMode = "sendiri" | "baru";
export type OwnAccount = { email: string; password: string };

export function supportsOwnJaspayAccount(options?: Record<string, unknown>): boolean {
  const mode = options?.["mode"];
  const choices = mode && typeof mode === "object" ? (mode as Record<string, unknown>)["pilihan"] : undefined;
  return Array.isArray(choices) && choices.includes("sendiri") && choices.includes("baru");
}

export function buildJaspayAccountOptions(input: {
  supportsMode: boolean;
  mode: AccountMode | null;
  accounts: OwnAccount[];
  password: string;
  hasPassword: boolean;
}): { mode?: AccountMode; accounts?: string[]; password?: string } {
  if (input.supportsMode && !input.mode) throw new Error("Pilih Akun Sendiri atau Akun Baru terlebih dahulu.");
  if (input.supportsMode && input.mode === "sendiri") {
    if (!input.accounts.length || input.accounts.some((a) => !/^[^\s@:]+@[^\s@:]+\.[^\s@:]+$/.test(a.email.trim()) || !a.password.trim())) {
      throw new Error("Isi email dan password setiap akun Anda.");
    }
    return { mode: "sendiri", accounts: input.accounts.map((a) => `${a.email.trim()}:${a.password}`) };
  }
  if (input.hasPassword && !input.password.trim()) throw new Error("Masukkan password untuk akun baru.");
  return {
    ...(input.supportsMode ? { mode: "baru" as const } : {}),
    ...(input.hasPassword ? { password: input.password } : {}),
  };
}

export type JaspayExtractedLink = { label: string; url: string };

const URL_MATCH_RE = /https?:\/\/[^\s"'<>|]+/gi;
const SKIP_LINK_KEYS = new Set(["qr", "qr_image", "qris", "qris_image", "logo", "logo_url", "image", "avatar"]);

function labelForJaspayUrl(url: string, keyHint = ""): string {
  const lowerUrl = url.toLowerCase();
  const lowerKey = keyHint.toLowerCase();
  if (lowerUrl.includes("pipopay") || lowerKey.includes("pipo")) return "Link Pipopay";
  if (lowerUrl.includes("gomail") || lowerKey.includes("gomail") || lowerKey.includes("mail") || lowerKey.includes("inbox")) return "Link Gomail";
  if (lowerKey.includes("pay") || lowerKey.includes("checkout") || lowerUrl.includes("cashier") || lowerUrl.includes("checkout")) return "Link Pembayaran";
  if (lowerKey.includes("invite") || lowerKey.includes("claim")) return "Link Klaim";
  return "Link";
}

/** Extracts all unique http(s) links from a Jaspay account or order payload (fields, arrays, nested objects, or pipe-delimited strings). */
export function extractJaspayLinks(source: unknown): JaspayExtractedLink[] {
  const seen = new Set<string>();
  const out: JaspayExtractedLink[] = [];

  const addUrls = (raw: string, keyHint: string) => {
    const matches = raw.match(URL_MATCH_RE);
    if (!matches) return;
    for (const m of matches) {
      const cleaned = m.replace(/[.,;)\]]+$/, "");
      if (!cleaned || seen.has(cleaned)) continue;
      seen.add(cleaned);
      out.push({ label: labelForJaspayUrl(cleaned, keyHint), url: cleaned });
    }
  };

  const walk = (val: unknown, keyHint: string, depth: number) => {
    if (depth > 3 || val == null) return;
    if (typeof val === "string") {
      if (val.includes("http://") || val.includes("https://")) addUrls(val, keyHint);
      return;
    }
    if (Array.isArray(val)) {
      for (const item of val) walk(item, keyHint, depth + 1);
      return;
    }
    if (typeof val === "object") {
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (SKIP_LINK_KEYS.has(k.toLowerCase())) continue;
        walk(v, k, depth + 1);
      }
    }
  };

  walk(source, "", 0);
  return out;
}

export function formatJaspayAccountCopy(acc: Record<string, unknown>, links: JaspayExtractedLink[]): string {
  const parts: string[] = [];
  if (typeof acc["email"] === "string" && acc["email"].trim()) parts.push(acc["email"].trim());
  if (typeof acc["password"] === "string" && acc["password"].trim()) parts.push(acc["password"].trim());
  for (const l of links) {
    if (!parts.includes(l.url)) parts.push(l.url);
  }
  return parts.join("|");
}