import { z } from "zod";

export const AI_KEY_PREFIX = "xensyi-";
export const AI_DEFAULT_MODEL = "deepseek-v4.1-flash";
export const AI_FALLBACK_MODELS = [
  "deepseek-v4.1-flash",
  "gemini-4-hydrogen",
  "gpt-6.3-astra",
  "claude-5.2-fable",
  "claude-5.5-opus",
  "deepseek-v4-pro",
  "deepseek-uncensored",
  "glm-5.3-uncensored",
  "glm-5-3-flash-uncensored",
  "claude-sonnet-5",
  "gpt-6-luna",
  "deepseek-v4-1-flash-1214",
  "deepseek-v4.1-flash-abliterated",
] as const;

export const AI_DEFAULTS = {
  dailyQuota: 200,
  rpmLimit: 20,
  maxUserConcurrent: 2,
  maxGlobalConcurrent: 4, // strictly below upstream's 5 concurrent limit
  maxKeysPerUser: 5,
  maxTokensCap: 8192,
  maxBodyBytes: 262_144, // 256 KB
  maxMessages: 64,
  maxMessageChars: 32_000,
  modelsCacheTtlMs: 5 * 60 * 1000,
} as const;

export type CatalogModel = {
  id: string;
  object: "model";
  created: number;
  owned_by: string;
  name: string;
  is_default: boolean;
  available: boolean;
  description?: string;
};

/** Generates a cryptographically strong key: `xensyi-` + 36 hex chars (144 bits of entropy). */
export function generateAiApiKey(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${AI_KEY_PREFIX}${hex}`;
}

/** Returns safe display prefix, e.g. `xensyi-a1b2c3d4...` (never reveals the full key). */
export function keyPrefixOf(rawKey: string): string {
  return `${rawKey.slice(0, AI_KEY_PREFIX.length + 8)}...`;
}

export function isValidAiKeyFormat(raw: string): boolean {
  return /^xensyi-[a-zA-Z0-9_-]{32,128}$/.test(raw.trim());
}

/** Human-friendly display title derived purely from model ID (never invents specs/pricing). */
export function readableModelName(id: string): string {
  return id
    .split(/[/]+/)
    .pop()!
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => {
      if (/^v\d/i.test(part) || /^\d/.test(part)) return part;
      if (/^(gpt|ai|llm|r1|o1|o3|o4)$/i.test(part)) return part.toUpperCase();
      return part.charAt(0).toUpperCase() + part.slice(1);
    })
    .join(" ");
}

export function parseAllowlist(rawEnv: string | undefined, defaultModel = AI_DEFAULT_MODEL): string[] {
  const items = (rawEnv || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!items.length) return [...new Set([defaultModel, ...AI_FALLBACK_MODELS])];
  return [...new Set(items)];
}

/** Parses upstream OpenAI `/v1/models` payload into clean Xensyisme-branded model entries. */
export function parseUpstreamModels(
  payload: unknown,
  defaultModel: string,
  strictAllowlist?: Set<string> | null,
): CatalogModel[] {
  const rawList = Array.isArray((payload as Record<string, unknown> | null)?.["data"])
    ? ((payload as Record<string, unknown>)["data"] as unknown[])
    : Array.isArray(payload)
      ? payload
      : [];

  const seen = new Set<string>();
  const out: CatalogModel[] = [];
  const nowSec = Math.floor(Date.now() / 1000);

  for (const item of rawList) {
    if (!item || typeof item !== "object") continue;
    const r = item as Record<string, unknown>;
    const id = typeof r["id"] === "string" ? r["id"].trim() : "";
    if (!id || seen.has(id)) continue;
    if (strictAllowlist && strictAllowlist.size > 0 && !strictAllowlist.has(id)) continue;
    seen.add(id);

    const rawDesc = typeof r["description"] === "string" ? r["description"].trim() : "";
    // Strip any accidental mention of upstream domain/brand/internal wording from descriptions.
    const cleanDesc = rawDesc && !/elen\.web\.id|elen\s*ai|upstream/i.test(rawDesc) ? rawDesc.slice(0, 240) : undefined;
    const rawName = typeof r["name"] === "string" && r["name"].trim() && !/elen/i.test(r["name"])
      ? r["name"].trim().slice(0, 80)
      : readableModelName(id);
    const created = typeof r["created"] === "number" && Number.isFinite(r["created"]) ? r["created"] : nowSec;
    const statusStr = typeof r["status"] === "string" ? r["status"].toLowerCase() : "";
    const badgeStr = typeof r["badge"] === "string" ? r["badge"].toLowerCase() : "";
    const available =
      r["available"] === false ||
      statusStr === "unavailable" ||
      statusStr === "maintenance" ||
      badgeStr === "paused"
        ? false
        : true;

    out.push({
      id,
      object: "model",
      created,
      owned_by: "xensyisme",
      name: rawName,
      is_default: id === defaultModel,
      available,
      ...(cleanDesc ? { description: cleanDesc } : {}),
    });
  }

  // Put default model first for convenience.
  out.sort((a, b) => Number(b.is_default) - Number(a.is_default) || a.id.localeCompare(b.id));
  return out;
}

export function buildFallbackModels(fallbackIds: string[], defaultModel: string): CatalogModel[] {
  const nowSec = Math.floor(Date.now() / 1000);
  const unique = [...new Set([defaultModel, ...fallbackIds].filter(Boolean))];
  return unique.map((id) => ({
    id,
    object: "model",
    created: nowSec,
    owned_by: "xensyisme",
    name: readableModelName(id),
    is_default: id === defaultModel,
    available: false,
  }));
}

const contentPartSchema = z.union([
  z.object({ type: z.literal("text"), text: z.string().max(AI_DEFAULTS.maxMessageChars) }),
  z.object({ type: z.string().max(40) }).passthrough(),
]);

const messageSchema = z.object({
  role: z.enum(["system", "user", "assistant", "tool", "developer"]),
  content: z.union([
    z.string().max(AI_DEFAULTS.maxMessageChars),
    z.array(contentPartSchema).min(1).max(16),
    z.null(),
  ]),
  name: z.string().max(80).optional(),
});

export function validateChatPayload(raw: unknown, maxTokensCap: number) {
  const schema = z.object({
    model: z.string().trim().min(1, "Field model wajib diisi.").max(120),
    messages: z
      .array(messageSchema)
      .min(1, "Field messages harus berisi minimal 1 pesan.")
      .max(AI_DEFAULTS.maxMessages, `Maksimal ${AI_DEFAULTS.maxMessages} pesan per request.`),
    stream: z.boolean().optional().default(false),
    temperature: z.number().min(0).max(2).optional(),
    top_p: z.number().min(0).max(1).optional(),
    max_tokens: z.number().int().min(1).max(maxTokensCap).optional(),
    presence_penalty: z.number().min(-2).max(2).optional(),
    frequency_penalty: z.number().min(-2).max(2).optional(),
    stop: z.union([z.string().max(100), z.array(z.string().max(100)).max(4)]).optional(),
  });
  return schema.safeParse(raw);
}

export function openAiErrorBody(message: string, type = "invalid_request_error", code: string | null = null) {
  return {
    error: {
      message,
      type,
      param: null,
      code,
    },
  };
}

/** Sanitizes any upstream error so upstream hostnames/names can never leak to users. */
export function sanitizeUpstreamError(status: number): { status: number; message: string; type: string; code: string } {
  if (status === 429) {
    return {
      status: 429,
      message: "Layanan AI sedang sibuk. Silakan coba lagi beberapa detik lagi.",
      type: "rate_limit_error",
      code: "rate_limit_exceeded",
    };
  }
  if (status === 503 || status === 502 || status === 504) {
    return {
      status: 503,
      message: "Model AI sedang maintenance atau sementara tidak tersedia. Coba lagi nanti.",
      type: "server_error",
      code: "service_unavailable",
    };
  }
  if (status === 400 || status === 422) {
    return {
      status: 400,
      message: "Permintaan tidak dapat diproses oleh model. Periksa parameter atau panjang pesan.",
      type: "invalid_request_error",
      code: "bad_request",
    };
  }
  return {
    status: 502,
    message: "Terjadi gangguan sementara pada layanan AI Xensyisme. Silakan coba lagi.",
    type: "server_error",
    code: "upstream_error",
  };
}
