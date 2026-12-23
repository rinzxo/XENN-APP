#!/usr/bin/env node
/**
 * 1-command Expo OTA publisher to Cloudflare R2 (zero extra dependencies).
 * Usage: node scripts/publish-ota.mjs [android|ios]
 */
import crypto from "node:crypto";
import { execSync } from "node:child_process";
import fs from "node:fs";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileDir = path.resolve(__dirname, "..");
const rootDir = path.resolve(mobileDir, "..");

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  for (const rawLine of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq <= 0) continue;
    const k = line.slice(0, eq).trim();
    let v = line.slice(eq + 1).trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (!process.env[k]) process.env[k] = v;
  }
}

loadEnvFile(path.join(rootDir, ".env.local"));
loadEnvFile(path.join(rootDir, ".env"));
loadEnvFile(path.join(mobileDir, ".env"));

const platform = (process.argv[2] || "android").trim().toLowerCase();
if (platform !== "android" && platform !== "ios") {
  console.error("Usage: node scripts/publish-ota.mjs [android|ios]");
  process.exit(1);
}

const cfg = {
  accountId: (process.env.R2_ACCOUNT_ID || "").trim(),
  accessKeyId: (process.env.R2_ACCESS_KEY_ID || "").trim(),
  secretAccessKey: (process.env.R2_SECRET_ACCESS_KEY || "").trim(),
  bucket: (process.env.R2_BUCKET || "").trim(),
};
if (!cfg.accountId || !cfg.accessKeyId || !cfg.secretAccessKey || !cfg.bucket) {
  console.error("Env R2 belum lengkap! Pastikan R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET ada di .env");
  process.exit(1);
}

const appJson = JSON.parse(fs.readFileSync(path.join(mobileDir, "app.json"), "utf8"));
const runtimeVersion = String(appJson.expo?.version || "1.0.0").trim();
const outDir = path.join(mobileDir, "dist-ota");

const skipExport = process.argv.includes("--skip-export");
if (!skipExport || !fs.existsSync(path.join(outDir, "metadata.json"))) {
  console.log(`[OTA] Exporting ${platform} bundle (runtimeVersion ${runtimeVersion})...`);
  fs.rmSync(outDir, { recursive: true, force: true });
  execSync(`npx expo export --platform ${platform} --output-dir dist-ota`, {
    cwd: mobileDir,
    stdio: "inherit",
  });
} else {
  console.log(`[OTA] Reusing existing dist-ota (runtimeVersion ${runtimeVersion})...`);
}

const metaPath = path.join(outDir, "metadata.json");
if (!fs.existsSync(metaPath)) {
  console.error("metadata.json tidak ditemukan di dist-ota/");
  process.exit(1);
}
const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
const pMeta = meta.fileMetadata?.[platform];
if (!pMeta?.bundle) {
  console.error(`Bundle untuk platform ${platform} tidak ditemukan di metadata.json`);
  process.exit(1);
}

const MIME_MAP = {
  js: "application/javascript",
  hbc: "application/javascript",
  bundle: "application/javascript",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  svg: "image/svg+xml",
  ttf: "font/ttf",
  otf: "font/otf",
  woff: "font/woff",
  woff2: "font/woff2",
  json: "application/json",
};

function mimeFor(ext) {
  const clean = String(ext || "").replace(/^\./, "").toLowerCase();
  return MIME_MAP[clean] || "application/octet-stream";
}

function sha256Base64Url(buf) {
  return crypto.createHash("sha256").update(buf).digest("base64url");
}

function md5Hex(buf) {
  return crypto.createHash("md5").update(buf).digest("hex");
}

function encodeS3Path(key) {
  return key.split("/").map((seg) => encodeURIComponent(seg)).join("/");
}

function hmac(key, data) {
  return crypto.createHmac("sha256", key).update(data).digest();
}

function presignPut(key, contentType, contentLength) {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const host = `${cfg.accountId}.r2.cloudflarestorage.com`;
  const canonicalUri = `/${encodeURIComponent(cfg.bucket)}/${encodeS3Path(key)}`;
  const scope = `${dateStamp}/auto/s3/aws4_request`;

  const headers = {
    "content-length": String(contentLength),
    "content-type": contentType,
    host,
  };
  const headerKeys = Object.keys(headers).sort();
  const signedHeaders = headerKeys.join(";");
  const canonicalHeaders = headerKeys.map((k) => `${k}:${headers[k]}\n`).join("");

  const qp = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${cfg.accessKeyId}/${scope}`],
    ["X-Amz-Date", amzDate],
    ["X-Amz-Expires", "600"],
    ["X-Amz-SignedHeaders", signedHeaders],
  ].sort((a, b) => a[0].localeCompare(b[0]));
  const canonicalQuery = qp.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");

  const canonicalRequest = [
    "PUT",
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
    crypto.createHash("sha256").update(canonicalRequest).digest("hex"),
  ].join("\n");

  const kDate = hmac(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, "auto");
  const kService = hmac(kRegion, "s3");
  const kSigning = hmac(kService, "aws4_request");
  const signature = crypto.createHmac("sha256", kSigning).update(stringToSign).digest("hex");

  return `https://${host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

function putHttpsIPv4(urlStr, buf, contentType) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const req = https.request(
      {
        hostname: u.hostname,
        port: 443,
        path: `${u.pathname}${u.search}`,
        method: "PUT",
        family: 4,
        timeout: 60_000,
        headers: {
          "content-type": contentType,
          "content-length": String(buf.length),
        },
      },
      (res) => {
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          if (body.length < 400) body += chunk;
        });
        res.on("end", () => resolve({ status: res.statusCode ?? 0, body }));
      },
    );
    req.on("timeout", () => req.destroy(new Error("PUT timeout 60s")));
    req.on("error", reject);
    req.end(buf);
  });
}

async function uploadToR2(key, buf, contentType) {
  let lastErr;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const url = presignPut(key, contentType, buf.length);
      const res = await putHttpsIPv4(url, buf, contentType);
      if (res.status >= 200 && res.status < 300) return;
      lastErr = new Error(`Upload gagal (${res.status}) untuk ${key}: ${res.body.slice(0, 200)}`);
      if (res.status >= 400 && res.status < 500 && res.status !== 429) throw lastErr;
    } catch (err) {
      lastErr = err;
    }
    if (attempt < 4) {
      await new Promise((r) => setTimeout(r, 1500 * attempt));
    }
  }
  throw lastErr;
}

const releaseId = crypto.randomUUID();
const prefix = `ota/${runtimeVersion}/${platform}/${releaseId}`;

const bundleFullPath = path.join(outDir, pMeta.bundle);
const bundleBuf = fs.readFileSync(bundleFullPath);
const bundleKey = `${prefix}/${path.basename(pMeta.bundle)}`;
console.log(`[OTA] Uploading launch bundle (${(bundleBuf.length / 1024 / 1024).toFixed(2)} MB)...`);
await uploadToR2(bundleKey, bundleBuf, "application/javascript");

const launchAsset = {
  hash: sha256Base64Url(bundleBuf),
  key: md5Hex(bundleBuf),
  contentType: "application/javascript",
  r2Key: bundleKey,
  fileExtension: ".bundle",
};

const assets = [];
const rawAssets = Array.isArray(pMeta.assets) ? pMeta.assets : [];
console.log(`[OTA] Uploading ${rawAssets.length} assets...`);
for (const a of rawAssets) {
  const abs = path.join(outDir, a.path);
  if (!fs.existsSync(abs)) continue;
  const buf = fs.readFileSync(abs);
  const ext = a.ext ? `.${String(a.ext).replace(/^\./, "")}` : path.extname(a.path);
  const contentType = mimeFor(ext);
  const assetKey = md5Hex(buf);
  const r2Key = `${prefix}/assets/${assetKey}${ext}`;
  await uploadToR2(r2Key, buf, contentType);
  assets.push({
    hash: sha256Base64Url(buf),
    key: assetKey,
    contentType,
    r2Key,
    ...(ext ? { fileExtension: ext } : {}),
  });
}

const manifest = {
  id: releaseId,
  createdAt: new Date().toISOString(),
  runtimeVersion,
  launchAsset,
  assets,
  metadata: {},
  extra: {
    expoClient: appJson.expo,
  },
};

const manifestBuf = Buffer.from(JSON.stringify(manifest, null, 2), "utf8");
const latestKey = `ota/${runtimeVersion}/${platform}/latest.json`;
await uploadToR2(latestKey, manifestBuf, "application/json");

fs.rmSync(outDir, { recursive: true, force: true });
console.log(`\n[OTA] SUKSES! Update ${platform} v${runtimeVersion} dipublikasikan!`);
console.log(`      Release ID : ${releaseId}`);
console.log(`      Manifest   : ${latestKey}`);
console.log(`      Endpoint   : https://xensyismesupply.web.id/api/public/ota/manifest`);
