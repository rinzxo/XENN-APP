import { describe, expect, it } from "vitest";
import {
  METHOD_MAX_IMAGE_BYTES,
  METHOD_MAX_VIDEO_BYTES_R2,
  METHOD_MAX_VIDEO_BYTES_SUPABASE,
  presignR2Url,
  validateMethodMediaFile,
} from "./r2.server";

describe("validateMethodMediaFile", () => {
  it("accepts valid image within 5MB", () => {
    expect(validateMethodMediaFile("image/jpeg", 1024 * 1024, true)).toEqual({
      mediaType: "image",
      ext: "jpg",
      mime: "image/jpeg",
    });
  });

  it("rejects image above 5MB", () => {
    expect(() => validateMethodMediaFile("image/png", METHOD_MAX_IMAGE_BYTES + 1, true)).toThrow(/5 MB/);
  });

  it("enforces 100MB video cap on R2 and 50MB on Supabase fallback", () => {
    expect(validateMethodMediaFile("video/mp4", 80 * 1024 * 1024, true).mediaType).toBe("video");
    expect(() => validateMethodMediaFile("video/mp4", METHOD_MAX_VIDEO_BYTES_R2 + 1, true)).toThrow(/100 MB/);
    expect(() => validateMethodMediaFile("video/mp4", METHOD_MAX_VIDEO_BYTES_SUPABASE + 1, false)).toThrow(/50 MB/);
  });

  it("rejects unsupported MIME types", () => {
    expect(() => validateMethodMediaFile("application/pdf", 1024, true)).toThrow(/Format file/);
  });
});

describe("presignR2Url", () => {
  it("creates a signed R2 SigV4 PUT url with content-length signed", async () => {
    const url = await presignR2Url({
      method: "PUT",
      key: "methods/test.mp4",
      expiresSec: 300,
      contentType: "video/mp4",
      contentLength: 12345,
      cfg: {
        configured: true,
        accountId: "acc123",
        accessKeyId: "key123",
        secretAccessKey: "secret123",
        bucket: "xensy-methods",
      },
    });
    const parsed = new URL(url);
    expect(parsed.hostname).toBe("acc123.r2.cloudflarestorage.com");
    expect(parsed.pathname).toBe("/xensy-methods/methods/test.mp4");
    expect(parsed.searchParams.get("X-Amz-Algorithm")).toBe("AWS4-HMAC-SHA256");
    expect(parsed.searchParams.get("X-Amz-SignedHeaders")).toBe("content-length;content-type;host");
    expect(parsed.searchParams.get("X-Amz-Signature")).toMatch(/^[a-f0-9]{64}$/);
  });
});

