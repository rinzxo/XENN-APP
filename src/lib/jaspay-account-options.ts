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