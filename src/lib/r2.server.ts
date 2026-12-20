import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { randomChars } from "./security.server";

export const METHOD_MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
export const METHOD_MAX_VIDEO_BYTES_R2 = 100 * 1024 * 1024; // 100 MB
export const METHOD_MAX_VIDEO_BYTES_SUPABASE = 50 * 1024 * 1024; // 50 MB (Supabase Free cap)

const IMAGE_EXT: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

const VIDEO_EXT: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

export type StorageProvider = "r2" | "supabase";

export function r2Config() {
  const accountId = (process.env["R2_ACCOUNT_ID"] || "").trim();
  const accessKeyId = (process.env["R2_ACCESS_KEY_ID"] || "").trim();
  const secretAccessKey = (process.env["R2_SECRET_ACCESS_KEY"] || "").trim();
  const bucket = (process.env["R2_BUCKET"] || "").trim();
  const configured = Boolean(accountId && accessKeyId && secretAccessKey && bucket);
  return { configured, accountId, accessKeyId, secretAccessKey, bucket };
}

export function validateMethodMediaFile(mimeType: string, sizeBytes: number, usingR2: boolean) {
  const mime = mimeType.trim().toLowerCase();
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    throw new Error("Ukuran file tidak valid.");
  }
  if (mime in IMAGE_EXT) {
    if (sizeBytes > METHOD_MAX_IMAGE_BYTES) {
      throw new Error("Ukuran foto maksimal 5 MB.");
    }
    return { mediaType: "image" as const, ext: IMAGE_EXT[mime]!, mime };
  }
  if (mime in VIDEO_EXT) {
    const maxBytes = usingR2 ? METHOD_MAX_VIDEO_BYTES_R2 : METHOD_MAX_VIDEO_BYTES_SUPABASE;
    if (sizeBytes > maxBytes) {
      throw new Error(`Ukuran video maksimal ${Math.round(maxBytes / (1024 * 1024))} MB.`);
    }
    return { mediaType: "video" as const, ext: VIDEO_EXT[mime]!, mime };
  }
  throw new Error("Format file harus foto (PNG/JPG/WEBP/GIF) atau video (MP4/WEBM/MOV).");
}

function toHex(buf: ArrayBuffer) {
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256HexStr(text: string) {
  return toHex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
}

async function hmacSha256(key: ArrayBuffer | Uint8Array, msg: string) {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    key as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(msg));
}

function encodeS3Path(key: string) {
  return key
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

/** Pure Web Crypto AWS S3 Signature V4 presigned URL for Cloudflare R2. */
export async function presignR2Url(opts: {
  method: "GET" | "PUT" | "DELETE";
  key: string;
  expiresSec: number;
  contentType?: string;
  contentLength?: number;
  cfg?: ReturnType<typeof r2Config>;
}) {
  const cfg = opts.cfg ?? r2Config();
  if (!cfg.configured) throw new Error("Cloudflare R2 belum dikonfigurasi.");

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeURIComponent(cfg.bucket)}/${encodeS3Path(opts.key)}`;
  const scope = `${dateStamp}/auto/s3/aws4_request`;

  const signedHeaderMap: Record<string, string> = { host };
  if (opts.contentLength !== undefined) signedHeaderMap["content-length"] = String(opts.contentLength);
  if (opts.contentType) signedHeaderMap["content-type"] = opts.contentType;

  const signedHeaderKeys = Object.keys(signedHeaderMap).sort();
  const signedHeaders = signedHeaderKeys.join(";");
  const canonicalHeaders = signedHeaderKeys.map((k) => `${k}:${signedHeaderMap[k]}\n`).join("");

  const queryParams: [string, string][] = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${cfg.accessKeyId}/${scope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", String(Math.max(30, Math.min(3600, opts.expiresSec)))],
    ["X-Amz-SignedHeaders", signedHeaders],
  ];
  queryParams.sort((a, b) => a[0].localeCompare(b[0]));
  const canonicalQuery = queryParams.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");

  const canonicalRequest = [
    opts.method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    "UNSIGNED-PAYLOAD",
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256HexStr(canonicalRequest),
  ].join("\n");

  const kDate = await hmacSha256(new TextEncoder().encode(`AWS4${cfg.secretAccessKey}`), dateStamp);
  const kRegion = await hmacSha256(kDate, "auto");
  const kService = await hmacSha256(kRegion, "s3");
  const kSigning = await hmacSha256(kService, "aws4_request");
  const signature = toHex(await hmacSha256(kSigning, stringToSign));

  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

export async function createMethodUploadTarget(mimeType: string, sizeBytes: number) {
  const cfg = r2Config();
  const info = validateMethodMediaFile(mimeType, sizeBytes, cfg.configured);
  const path = `methods/${Date.now().toString(36)}-${randomChars(10)}.${info.ext}`;

  if (cfg.configured) {
    const uploadUrl = await presignR2Url({
      method: "PUT",
      key: path,
      expiresSec: 600,
      contentType: info.mime,
      contentLength: sizeBytes,
      cfg,
    });
    return {
      provider: "r2" as const,
      path,
      mediaType: info.mediaType,
      mimeType: info.mime,
      uploadUrl,
      maxVideoMb: Math.round(METHOD_MAX_VIDEO_BYTES_R2 / (1024 * 1024)),
    };
  }

  const { data, error } = await supabaseAdmin.storage.from("media").createSignedUploadUrl(path);
  if (error || !data?.signedUrl) {
    throw new Error("Gagal membuat link upload media.");
  }
  return {
    provider: "supabase" as const,
    path,
    mediaType: info.mediaType,
    mimeType: info.mime,
    uploadUrl: data.signedUrl,
    maxVideoMb: Math.round(METHOD_MAX_VIDEO_BYTES_SUPABASE / (1024 * 1024)),
  };
}

export async function signMethodMediaUrl(provider: string, path: string, expiresSec = 300): Promise<string | null> {
  if (!path || !/^methods\/[A-Za-z0-9._-]+$/.test(path)) return null;
  if (provider === "r2") {
    const cfg = r2Config();
    if (!cfg.configured) return null;
    return presignR2Url({ method: "GET", key: path, expiresSec, cfg });
  }
  const { data, error } = await supabaseAdmin.storage.from("media").createSignedUrl(path, expiresSec);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}

export async function deleteMethodMediaObject(provider: string, path: string) {
  if (!path || !/^methods\/[A-Za-z0-9._-]+$/.test(path)) return;
  if (provider === "r2") {
    const cfg = r2Config();
    if (!cfg.configured) return;
    const url = await presignR2Url({ method: "DELETE", key: path, expiresSec: 120, cfg });
    await fetch(url, { method: "DELETE" }).catch(() => {});
    return;
  }
  await supabaseAdmin.storage.from("media").remove([path]).catch(() => {});
}
