import { describe, expect, it } from "vitest";
import {
  buildManifestResponse,
  buildNoUpdateResponse,
  isSafeOtaR2Key,
  latestManifestR2Key,
  normalizeOtaPlatform,
  normalizeRuntimeVersion,
} from "./ota";

describe("ota helpers", () => {
  it("validates platform, runtimeVersion, and R2 keys", () => {
    expect(normalizeOtaPlatform("Android")).toBe("android");
    expect(normalizeOtaPlatform("ios")).toBe("ios");
    expect(normalizeOtaPlatform("web")).toBeNull();

    expect(normalizeRuntimeVersion("1.0.0")).toBe("1.0.0");
    expect(normalizeRuntimeVersion("../etc")).toBeNull();

    expect(latestManifestR2Key("1.0.0", "android")).toBe("ota/1.0.0/android/latest.json");
    expect(isSafeOtaR2Key("ota/1.0.0/android/rel1/bundle.hbc")).toBe(true);
    expect(isSafeOtaR2Key("ota/1.0.0/../secret")).toBe(false);
    expect(isSafeOtaR2Key("methods/file.mp4")).toBe(false);
  });

  it("builds Expo Updates Protocol v1 multipart/mixed responses", async () => {
    const noUp = buildNoUpdateResponse();
    expect(noUp.headers.get("expo-protocol-version")).toBe("1");
    expect(noUp.headers.get("expo-sfv-version")).toBe("0");
    expect(noUp.headers.get("content-type")).toContain("multipart/mixed");
    expect(await noUp.text()).toContain('"noUpdateAvailable"');

    const res = buildManifestResponse({
      id: "11111111-1111-4111-8111-111111111111",
      createdAt: "2026-12-23T10:00:00.000Z",
      runtimeVersion: "1.0.0",
      launchAsset: {
        hash: "abc",
        key: "k1",
        contentType: "application/javascript",
        url: "https://example.com/bundle.hbc",
        fileExtension: ".bundle",
      },
      assets: [],
      metadata: {},
      extra: {},
    });
    const text = await res.text();
    expect(text).toContain('name="manifest"');
    expect(text).toContain('name="extensions"');
    expect(text).toContain("https://example.com/bundle.hbc");
  });
});
