import { describe, expect, it } from "vitest";
import {
  AI_DEFAULT_MODEL,
  buildFallbackModels,
  generateAiApiKey,
  isValidAiKeyFormat,
  keyPrefixOf,
  parseAllowlist,
  parseUpstreamModels,
  readableModelName,
  sanitizeUpstreamError,
  validateChatPayload,
} from "./ai-gateway-rules";

describe("ai-gateway-rules", () => {
  it("generates strong xensyi- API keys with safe prefix", () => {
    const key = generateAiApiKey();
    expect(key.startsWith("xensyi-")).toBe(true);
    expect(key.length).toBeGreaterThanOrEqual(39);
    expect(isValidAiKeyFormat(key)).toBe(true);
    expect(isValidAiKeyFormat("sk-123")).toBe(false);
    expect(keyPrefixOf(key)).toBe(`${key.slice(0, 15)}...`);
  });

  it("parses upstream models, strips upstream branding, and marks default first", () => {
    const models = parseUpstreamModels(
      {
        data: [
          { id: "qwen-3-coder", description: "Powered by Elen AI Router" },
          { id: "deepseek-v4.1-flash", description: "Fast reasoning model" },
        ],
      },
      AI_DEFAULT_MODEL,
    );
    expect(models).toHaveLength(2);
    expect(models[0]?.id).toBe("deepseek-v4.1-flash");
    expect(models[0]?.is_default).toBe(true);
    expect(models[0]?.owned_by).toBe("xensyisme");
    expect(models[0]?.description).toBe("Fast reasoning model");
    expect(models[1]?.description).toBeUndefined();
  });

  it("builds fallback allowlist models when upstream is down", () => {
    const list = parseAllowlist("deepseek-v4.1-flash, qwen-3-32b");
    const fallback = buildFallbackModels(list, AI_DEFAULT_MODEL);
    expect(fallback.map((m) => m.id)).toEqual(["deepseek-v4.1-flash", "qwen-3-32b"]);
    expect(fallback.every((m) => m.available === false)).toBe(true);
    expect(readableModelName("deepseek-v4.1-flash")).toBe("Deepseek v4.1 Flash");
  });

  it("validates OpenAI chat payloads and enforces max_tokens cap", () => {
    const ok = validateChatPayload(
      { model: "deepseek-v4.1-flash", messages: [{ role: "user", content: "Halo" }], max_tokens: 1000 },
      8192,
    );
    expect(ok.success).toBe(true);

    const tooManyTokens = validateChatPayload(
      { model: "deepseek-v4.1-flash", messages: [{ role: "user", content: "Halo" }], max_tokens: 99999 },
      8192,
    );
    expect(tooManyTokens.success).toBe(false);

    const emptyMsgs = validateChatPayload({ model: "deepseek-v4.1-flash", messages: [] }, 8192);
    expect(emptyMsgs.success).toBe(false);
  });

  it("sanitizes upstream errors without leaking upstream URL or brand", () => {
    for (const code of [400, 403, 429, 500, 503]) {
      const res = sanitizeUpstreamError(code);
      expect(res.message.toLowerCase()).not.toContain("elen");
      expect(res.message.toLowerCase()).not.toContain("router");
    }
  });
});
