import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { membershipState } from "./reseller-api.server";
import { sha256Hex } from "./security.server";
import {
  AI_DEFAULTS,
  AI_DEFAULT_MODEL,
  buildFallbackModels,
  isValidAiKeyFormat,
  openAiErrorBody,
  parseAllowlist,
  parseUpstreamModels,
  sanitizeUpstreamError,
  validateChatPayload,
  type CatalogModel,
} from "./ai-gateway-rules";

function envInt(name: string, fallback: number, min: number, max: number): number {
  const raw = Number(process.env[name]);
  if (!Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(raw)));
}

export function aiGatewayConfig() {
  const rawBase = (process.env["UPSTREAM_BASE_URL"] || "").trim().replace(/^["']|["']$/g, "").replace(/\/+$/, "");
  const upstreamBaseUrl = rawBase ? (/\/v1$/i.test(rawBase) ? rawBase : `${rawBase}/v1`) : "";
  const upstreamApiKey = (process.env["UPSTREAM_API_KEY"] || "free").trim().replace(/^["']|["']$/g, "") || "free";
  const defaultModel = (process.env["AI_DEFAULT_MODEL"] || AI_DEFAULT_MODEL).trim() || AI_DEFAULT_MODEL;
  const rawAllowlist = (process.env["AI_MODEL_ALLOWLIST"] || "").trim();
  const fallbackAllowlist = parseAllowlist(rawAllowlist, defaultModel);
  const strictAllowlist = rawAllowlist ? new Set(fallbackAllowlist) : null;

  return {
    upstreamBaseUrl,
    upstreamApiKey,
    defaultModel,
    fallbackAllowlist,
    strictAllowlist,
    dailyQuota: envInt("AI_DAILY_QUOTA", AI_DEFAULTS.dailyQuota, 1, 100_000),
    rpmLimit: envInt("AI_RPM_LIMIT", AI_DEFAULTS.rpmLimit, 1, 1000),
    maxUserConcurrent: envInt("AI_MAX_USER_CONCURRENT", AI_DEFAULTS.maxUserConcurrent, 1, 10),
    maxGlobalConcurrent: envInt("AI_MAX_GLOBAL_CONCURRENT", AI_DEFAULTS.maxGlobalConcurrent, 1, 10),
    maxKeysPerUser: envInt("AI_MAX_KEYS_PER_USER", AI_DEFAULTS.maxKeysPerUser, 1, 20),
    maxTokensCap: envInt("AI_MAX_TOKENS_CAP", AI_DEFAULTS.maxTokensCap, 64, 32_768),
    maxBodyBytes: envInt("AI_MAX_BODY_BYTES", AI_DEFAULTS.maxBodyBytes, 4096, 1_048_576),
    upstreamTimeoutMs: envInt("AI_UPSTREAM_TIMEOUT_MS", 55_000, 10_000, 300_000),
  };
}

export function todayWibDate(): string {
  const wib = new Date(Date.now() + 7 * 3600_000);
  return wib.toISOString().slice(0, 10);
}

type ModelsCache = {
  fetchedAt: number;
  status: "online" | "degraded";
  models: CatalogModel[];
};

let modelsCache: ModelsCache | null = null;

/** Fetches & caches available models from upstream (5 min TTL) with safe fallback allowlist. */
export async function getCatalogModels(forceRefresh = false): Promise<{
  status: "online" | "degraded";
  defaultModel: string;
  models: CatalogModel[];
}> {
  const cfg = aiGatewayConfig();
  if (!forceRefresh && modelsCache && Date.now() - modelsCache.fetchedAt < AI_DEFAULTS.modelsCacheTtlMs) {
    return { status: modelsCache.status, defaultModel: cfg.defaultModel, models: modelsCache.models };
  }

  if (cfg.upstreamBaseUrl) {
    try {
      const res = await fetch(`${cfg.upstreamBaseUrl}/models`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          Authorization: `Bearer ${cfg.upstreamApiKey}`,
        },
        signal: AbortSignal.timeout(12_000),
      });
      if (res.ok) {
        const json = await res.json().catch(() => null);
        const parsed = parseUpstreamModels(json, cfg.defaultModel, cfg.strictAllowlist);
        if (parsed.length > 0) {
          modelsCache = { fetchedAt: Date.now(), status: "online", models: parsed };
          return { status: "online", defaultModel: cfg.defaultModel, models: parsed };
        }
      }
    } catch {
      // Fall through cleanly to fallback allowlist without exposing upstream errors.
    }
  }

  const fallback = buildFallbackModels(cfg.fallbackAllowlist, cfg.defaultModel);
  modelsCache = { fetchedAt: Date.now() - AI_DEFAULTS.modelsCacheTtlMs + 30_000, status: "degraded", models: fallback };
  return { status: "degraded", defaultModel: cfg.defaultModel, models: fallback };
}

export function aiCorsHeaders(extra: Record<string, string> = {}): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Cache-Control": "no-store",
    ...extra,
  };
}

function aiJson(body: unknown, status = 200, extraHeaders: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: aiCorsHeaders({ "Content-Type": "application/json; charset=utf-8", ...extraHeaders }),
  });
}

export async function authenticateAiKey(request: Request): Promise<
  | { ok: true; customerId: string; keyId: string; keyDailyQuota: number | null }
  | { ok: false; response: Response }
> {
  const auth = (request.headers.get("authorization") || "").trim();
  const rawKey = /^bearer\s+/i.test(auth) ? auth.replace(/^bearer\s+/i, "").trim() : "";
  if (!isValidAiKeyFormat(rawKey)) {
    return {
      ok: false,
      response: aiJson(openAiErrorBody("API key tidak valid atau tidak ditemukan.", "authentication_error", "invalid_api_key"), 401),
    };
  }

  const hash = await sha256Hex(rawKey);
  const { data: row, error } = await (supabaseAdmin as any)
    .from("ai_api_keys")
    .select("id, customer_id, daily_quota, is_active")
    .eq("key_hash", hash)
    .maybeSingle();

  if (error || !row || !row.is_active) {
    return {
      ok: false,
      response: aiJson(openAiErrorBody("API key salah atau sudah dicabut.", "authentication_error", "invalid_api_key"), 401),
    };
  }

  // Strictly require active subscription or Trial (same policy as all Xensyisme tools).
  const gate = await membershipState(row.customer_id, "tools", "auto_create");
  if (!gate.allowed) {
    return {
      ok: false,
      response: aiJson(
        openAiErrorBody(gate.message || "Langganan aktif diperlukan untuk memakai API AI Xensyisme.", "permission_error", "subscription_required"),
        403,
      ),
    };
  }

  return {
    ok: true,
    customerId: row.customer_id as string,
    keyId: row.id as string,
    keyDailyQuota: typeof row.daily_quota === "number" ? row.daily_quota : null,
  };
}

async function logUsage(entry: {
  customerId: string;
  keyId: string | null;
  model: string;
  status: "success" | "error";
  httpStatus: number;
  durationMs: number;
  promptTokens?: number | null;
  completionTokens?: number | null;
  totalTokens?: number | null;
}) {
  try {
    await (supabaseAdmin as any).from("ai_usage_logs").insert({
      customer_id: entry.customerId,
      api_key_id: entry.keyId,
      model: entry.model,
      status: entry.status,
      http_status: entry.httpStatus,
      duration_ms: Math.max(0, Math.round(entry.durationMs)),
      prompt_tokens: entry.promptTokens ?? null,
      completion_tokens: entry.completionTokens ?? null,
      total_tokens: entry.totalTokens ?? null,
    });
  } catch {
    // Never break user response on logging failure.
  }
}

async function releaseSlot(slotId: string | null) {
  if (!slotId) return;
  try {
    await (supabaseAdmin as any).rpc("ai_release_slot", { _slot_id: slotId });
  } catch {
    // Slot also has a DB TTL so it will self-expire safely.
  }
}

/** Shared OpenAI Chat Completions proxy used by both `/api/v1/chat/completions` and APK test chat. */
export async function executeChatCompletion(opts: {
  customerId: string;
  keyId: string | null;
  keyDailyQuota?: number | null;
  rawBodyText: string;
}): Promise<Response> {
  const cfg = aiGatewayConfig();
  const startedAt = Date.now();

  if (!cfg.upstreamBaseUrl) {
    return aiJson(
      openAiErrorBody("Layanan AI Xensyisme belum dikonfigurasi oleh admin.", "server_error", "service_unavailable"),
      503,
    );
  }

  const byteLen = new TextEncoder().encode(opts.rawBodyText).byteLength;
  if (byteLen > cfg.maxBodyBytes) {
    return aiJson(
      openAiErrorBody(`Ukuran request melebihi batas maksimal (${Math.round(cfg.maxBodyBytes / 1024)} KB).`, "invalid_request_error", "request_too_large"),
      413,
    );
  }

  let rawJson: unknown = null;
  try {
    rawJson = JSON.parse(opts.rawBodyText);
  } catch {
    return aiJson(openAiErrorBody("Body request harus berupa JSON yang valid.", "invalid_request_error", "invalid_json"), 400);
  }

  const parsed = validateChatPayload(rawJson, cfg.maxTokensCap);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message || "Parameter request tidak valid.";
    return aiJson(openAiErrorBody(firstMsg, "invalid_request_error", "invalid_payload"), 400);
  }

  const body = parsed.data;

  // Validate model against cached live catalog / allowlist.
  const catalog = await getCatalogModels(false);
  const allowedIds = new Set(catalog.models.map((m) => m.id));
  if (cfg.strictAllowlist && cfg.strictAllowlist.size > 0 && !cfg.strictAllowlist.has(body.model)) {
    return aiJson(openAiErrorBody(`Model "${body.model}" tidak tersedia di Xensyisme.`, "invalid_request_error", "model_not_found"), 400);
  }
  if (!allowedIds.has(body.model)) {
    return aiJson(openAiErrorBody(`Model "${body.model}" tidak ditemukan. Cek daftar model di GET /api/v1/models.`, "invalid_request_error", "model_not_found"), 400);
  }

  // 1. Per-user RPM check (Postgres-backed via existing hit_rate_limit).
  const { data: rpmOk } = await supabaseAdmin.rpc("hit_rate_limit", {
    _bucket: `ai_rpm:${opts.customerId}`,
    _max: cfg.rpmLimit,
    _window_seconds: 60,
  });
  if (rpmOk === false) {
    return aiJson(
      openAiErrorBody(`Terlalu banyak permintaan. Maksimal ${cfg.rpmLimit} request per menit.`, "rate_limit_error", "rate_limit_exceeded"),
      429,
      { "Retry-After": "15" },
    );
  }

  // 2. Atomic daily quota + per-user concurrency + global concurrency (max 4 < upstream's 5).
  const dailyQuota = opts.keyDailyQuota ?? cfg.dailyQuota;
  const { data: slotRes, error: slotErr } = await (supabaseAdmin as any).rpc("ai_acquire_slot", {
    _customer: opts.customerId,
    _key_id: opts.keyId,
    _daily_quota: dailyQuota,
    _max_user_conc: cfg.maxUserConcurrent,
    _max_global_conc: cfg.maxGlobalConcurrent,
    _ttl_seconds: Math.ceil(cfg.upstreamTimeoutMs / 1000) + 30,
  });

  if (slotErr || !slotRes) {
    console.error("[ai-gateway] acquire slot error", slotErr);
    return aiJson(openAiErrorBody("Sistem sedang memproses antrean. Coba lagi sebentar.", "server_error", "queue_error"), 503);
  }

  if (!slotRes.ok) {
    const retryAfter = String(slotRes.retry_after ?? 5);
    const reason = String(slotRes.reason || "");
    const msg =
      reason === "DAILY_QUOTA_EXCEEDED"
        ? `Kuota harian API AI (${dailyQuota}/${dailyQuota}) sudah habis. Reset otomatis pukul 00:00 WIB.`
        : reason === "USER_CONCURRENT_LIMIT"
          ? `Maksimal ${cfg.maxUserConcurrent} request bersamaan per akun. Tunggu request sebelumnya selesai.`
          : "Server AI sedang padat. Coba lagi dalam beberapa detik.";
    return aiJson(openAiErrorBody(msg, "rate_limit_error", reason.toLowerCase() || "rate_limit_exceeded"), 429, {
      "Retry-After": retryAfter,
    });
  }

  const slotId = String(slotRes.slot_id);

  // Build sanitized upstream payload.
  const upstreamPayload: Record<string, unknown> = {
    model: body.model,
    messages: body.messages,
    stream: Boolean(body.stream),
  };
  if (body.temperature !== undefined) upstreamPayload["temperature"] = body.temperature;
  if (body.top_p !== undefined) upstreamPayload["top_p"] = body.top_p;
  if (body.max_tokens !== undefined) upstreamPayload["max_tokens"] = body.max_tokens;
  if (body.presence_penalty !== undefined) upstreamPayload["presence_penalty"] = body.presence_penalty;
  if (body.frequency_penalty !== undefined) upstreamPayload["frequency_penalty"] = body.frequency_penalty;
  if (body.stop !== undefined) upstreamPayload["stop"] = body.stop;

  let upstreamRes: Response;
  try {
    upstreamRes = await fetch(`${cfg.upstreamBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: body.stream ? "text/event-stream" : "application/json",
        Authorization: `Bearer ${cfg.upstreamApiKey}`,
      },
      body: JSON.stringify(upstreamPayload),
      signal: AbortSignal.timeout(cfg.upstreamTimeoutMs),
    });
  } catch {
    await releaseSlot(slotId);
    void logUsage({
      customerId: opts.customerId,
      keyId: opts.keyId,
      model: body.model,
      status: "error",
      httpStatus: 504,
      durationMs: Date.now() - startedAt,
    });
    return aiJson(
      openAiErrorBody("Permintaan ke model AI melebihi batas waktu. Coba kurangi panjang pesan atau coba lagi.", "server_error", "timeout"),
      504,
    );
  }

  if (!upstreamRes.ok) {
    await releaseSlot(slotId);
    const clean = sanitizeUpstreamError(upstreamRes.status);
    void logUsage({
      customerId: opts.customerId,
      keyId: opts.keyId,
      model: body.model,
      status: "error",
      httpStatus: clean.status,
      durationMs: Date.now() - startedAt,
    });
    const extra: Record<string, string> = clean.status === 429 ? { "Retry-After": "10" } : {};
    return aiJson(openAiErrorBody(clean.message, clean.type, clean.code), clean.status, extra);
  }

  // Streaming SSE pass-through (zero buffering; releases concurrency slot when stream ends or aborts).
  if (body.stream && upstreamRes.body) {
    const reader = upstreamRes.body.getReader();
    let released = false;
    const finish = (ok: boolean) => {
      if (released) return;
      released = true;
      void releaseSlot(slotId);
      void logUsage({
        customerId: opts.customerId,
        keyId: opts.keyId,
        model: body.model,
        status: ok ? "success" : "error",
        httpStatus: ok ? 200 : 502,
        durationMs: Date.now() - startedAt,
      });
    };

    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        try {
          const { done, value } = await reader.read();
          if (done) {
            controller.close();
            finish(true);
            return;
          }
          controller.enqueue(value);
        } catch (err) {
          controller.error(err);
          finish(false);
        }
      },
      async cancel() {
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
        finish(true);
      },
    });

    return new Response(stream, {
      status: 200,
      headers: aiCorsHeaders({
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      }),
    });
  }

  // Standard JSON response.
  try {
    const text = await upstreamRes.text();
    let usage: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | null = null;
    try {
      const parsedResp = JSON.parse(text) as { usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } };
      usage = parsedResp?.usage ?? null;
    } catch {
      // pass raw JSON if valid
    }
    await releaseSlot(slotId);
    void logUsage({
      customerId: opts.customerId,
      keyId: opts.keyId,
      model: body.model,
      status: "success",
      httpStatus: 200,
      durationMs: Date.now() - startedAt,
      promptTokens: typeof usage?.prompt_tokens === "number" ? usage.prompt_tokens : null,
      completionTokens: typeof usage?.completion_tokens === "number" ? usage.completion_tokens : null,
      totalTokens: typeof usage?.total_tokens === "number" ? usage.total_tokens : null,
    });
    return new Response(text, {
      status: 200,
      headers: aiCorsHeaders({ "Content-Type": "application/json; charset=utf-8" }),
    });
  } catch {
    await releaseSlot(slotId);
    void logUsage({
      customerId: opts.customerId,
      keyId: opts.keyId,
      model: body.model,
      status: "error",
      httpStatus: 502,
      durationMs: Date.now() - startedAt,
    });
    return aiJson(openAiErrorBody("Gagal membaca jawaban dari model AI.", "server_error", "upstream_error"), 502);
  }
}
