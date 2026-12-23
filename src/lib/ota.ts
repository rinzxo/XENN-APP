// Pure helpers for Expo Updates Protocol v1 (manifest + multipart/mixed responses).

export type StoredOtaAsset = {
  hash: string;
  key: string;
  contentType: string;
  r2Key: string;
  fileExtension?: string;
};

export type StoredOtaManifest = {
  id: string;
  createdAt: string;
  runtimeVersion: string;
  launchAsset: StoredOtaAsset;
  assets: StoredOtaAsset[];
  metadata?: Record<string, string>;
  extra?: Record<string, unknown>;
};

export type ResolvedOtaAsset = {
  hash: string;
  key: string;
  contentType: string;
  url: string;
  fileExtension?: string;
};

export type ResolvedOtaManifest = {
  id: string;
  createdAt: string;
  runtimeVersion: string;
  launchAsset: ResolvedOtaAsset;
  assets: ResolvedOtaAsset[];
  metadata: Record<string, string>;
  extra: Record<string, unknown>;
};

const SAFE_RUNTIME = /^[a-zA-Z0-9._-]{1,64}$/;
const SAFE_R2_OTA_KEY = /^ota\/[a-zA-Z0-9._/-]{1,300}$/;

export function normalizeOtaPlatform(raw: string | null | undefined): "android" | "ios" | null {
  const v = (raw || "").trim().toLowerCase();
  return v === "android" || v === "ios" ? v : null;
}

export function normalizeRuntimeVersion(raw: string | null | undefined): string | null {
  const v = (raw || "").trim();
  return SAFE_RUNTIME.test(v) ? v : null;
}

export function isSafeOtaR2Key(key: string): boolean {
  return SAFE_R2_OTA_KEY.test(key) && !key.includes("..");
}

export function latestManifestR2Key(runtimeVersion: string, platform: "android" | "ios"): string {
  return `ota/${runtimeVersion}/${platform}/latest.json`;
}

/** Builds a multipart/mixed Expo Updates Protocol v1 response for a manifest or directive. */
export function buildExpoMultipartResponse(
  parts: Array<{ name: string; body: unknown }>,
  boundary = "xensy-ota-boundary",
): Response {
  const chunks = parts.map((p) => {
    const json = JSON.stringify(p.body);
    return [
      `--${boundary}`,
      `Content-Disposition: form-data; name="${p.name}"`,
      "Content-Type: application/json; charset=utf-8",
      "",
      json,
    ].join("\r\n");
  });
  const payload = `${chunks.join("\r\n")}\r\n--${boundary}--\r\n`;
  return new Response(payload, {
    status: 200,
    headers: {
      "expo-protocol-version": "1",
      "expo-sfv-version": "0",
      "cache-control": "private, max-age=0",
      "content-type": `multipart/mixed; boundary=${boundary}`,
    },
  });
}

export function buildNoUpdateResponse(): Response {
  return buildExpoMultipartResponse([
    { name: "directive", body: { type: "noUpdateAvailable" } },
  ]);
}

export function buildManifestResponse(manifest: ResolvedOtaManifest): Response {
  return buildExpoMultipartResponse([
    { name: "manifest", body: manifest },
    { name: "extensions", body: { assetRequestHeaders: {} } },
  ]);
}
