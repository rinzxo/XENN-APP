import { createFileRoute } from "@tanstack/react-router";
import {
  buildManifestResponse,
  buildNoUpdateResponse,
  isSafeOtaR2Key,
  latestManifestR2Key,
  normalizeOtaPlatform,
  normalizeRuntimeVersion,
  type ResolvedOtaAsset,
  type StoredOtaAsset,
  type StoredOtaManifest,
} from "@/lib/ota";
import { presignR2Url, r2Config } from "@/lib/r2.server";
import { cached } from "@/lib/shared-cache.server";

async function resolveAssetUrl(r2Key: string, cfg: ReturnType<typeof r2Config>): Promise<string> {
  if (!isSafeOtaR2Key(r2Key)) throw new Error("INVALID_OTA_KEY");
  const publicBase = (process.env["R2_PUBLIC_URL"] || "").trim().replace(/\/+$/, "");
  if (publicBase) {
    return `${publicBase}/${r2Key}`;
  }
  return presignR2Url({ method: "GET", key: r2Key, expiresSec: 1800, cfg });
}

async function resolveAsset(asset: StoredOtaAsset, cfg: ReturnType<typeof r2Config>): Promise<ResolvedOtaAsset> {
  return {
    hash: asset.hash,
    key: asset.key,
    contentType: asset.contentType,
    url: await resolveAssetUrl(asset.r2Key, cfg),
    ...(asset.fileExtension ? { fileExtension: asset.fileExtension } : {}),
  };
}

async function readLatestManifest(runtimeVersion: string, platform: "android" | "ios"): Promise<StoredOtaManifest | null> {
  const cfg = r2Config();
  if (!cfg.configured) return null;
  const key = latestManifestR2Key(runtimeVersion, platform);
  return cached(`ota:${key}`, 30_000, async () => {
    const url = await presignR2Url({ method: "GET", key, expiresSec: 120, cfg });
    const res = await fetch(url, { signal: AbortSignal.timeout(10_000) });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`R2_READ_${res.status}`);
    const data = (await res.json()) as StoredOtaManifest;
    if (!data?.id || !data?.launchAsset?.r2Key) return null;
    return data;
  });
}

export const Route = createFileRoute("/api/public/ota/manifest")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const platform = normalizeOtaPlatform(
          request.headers.get("expo-platform") ?? url.searchParams.get("platform"),
        );
        const runtimeVersion = normalizeRuntimeVersion(
          request.headers.get("expo-runtime-version") ?? url.searchParams.get("runtime-version"),
        );
        if (!platform || !runtimeVersion) {
          return Response.json(
            { ok: false, error: "Header expo-platform (android/ios) dan expo-runtime-version wajib diisi." },
            { status: 400 },
          );
        }

        const cfg = r2Config();
        if (!cfg.configured) {
          return buildNoUpdateResponse();
        }

        try {
          const latest = await readLatestManifest(runtimeVersion, platform);
          if (!latest) return buildNoUpdateResponse();

          const currentId = (request.headers.get("expo-current-update-id") || "").trim();
          if (currentId && currentId === latest.id) {
            return buildNoUpdateResponse();
          }

          const [launchAsset, assets] = await Promise.all([
            resolveAsset(latest.launchAsset, cfg),
            Promise.all((latest.assets ?? []).map((a) => resolveAsset(a, cfg))),
          ]);

          return buildManifestResponse({
            id: latest.id,
            createdAt: latest.createdAt,
            runtimeVersion: latest.runtimeVersion,
            launchAsset,
            assets,
            metadata: latest.metadata ?? {},
            extra: latest.extra ?? {},
          });
        } catch (err) {
          console.error("[ota/manifest]", err);
          return Response.json({ ok: false, error: "Gagal membaca manifest OTA." }, { status: 500 });
        }
      },
    },
  },
});
