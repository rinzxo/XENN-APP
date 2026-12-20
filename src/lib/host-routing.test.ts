import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveHostRouting } from "./host-routing";

afterEach(() => {
  vi.unstubAllEnvs();
});

function req(url: string, host?: string) {
  return new Request(url, host ? { headers: { host } } : undefined);
}

describe("host-based subdomain routing", () => {
  it("leaves localhost untouched for development", () => {
    expect(resolveHostRouting(req("http://localhost:8080/"))).toBeNull();
    expect(resolveHostRouting(req("http://localhost:8080/admin"))).toBeNull();
  });

  it("redirects admin subdomain root to /admin and allows admin + api paths", () => {
    const r = resolveHostRouting(req("https://admin.xensyismesupply.web.id/"));
    expect(r?.status).toBe(302);
    expect(r?.headers.get("location")).toBe("https://admin.xensyismesupply.web.id/admin");

    expect(resolveHostRouting(req("https://admin.xensyismesupply.web.id/admin"))).toBeNull();
    expect(resolveHostRouting(req("https://admin.xensyismesupply.web.id/api/admin/method-upload"))).toBeNull();
    expect(resolveHostRouting(req("https://admin.xensyismesupply.web.id/_serverFn/abc"))).toBeNull();
  });

  it("serves download landing on download subdomain and blocks /admin with 404", async () => {
    vi.stubEnv("APK_DOWNLOAD_URL", "https://example.com/xensy.apk");
    vi.stubEnv("IOS_PWA_URL", "https://ios.xensyismesupply.web.id");

    const landing = resolveHostRouting(req("https://download.xensyismesupply.web.id/"));
    expect(landing?.status).toBe(200);
    const html = await landing?.text();
    expect(html).toContain("Download APK Android");
    expect(html).toContain("Buka Versi iOS");

    const blocked = resolveHostRouting(req("https://download.xensyismesupply.web.id/admin"));
    expect(blocked?.status).toBe(404);
  });

  it("blocks /admin and redirects / on root domain while keeping /api, /tools, and /gift active", () => {
    const blockedAdmin = resolveHostRouting(req("https://xensyismesupply.web.id/admin"));
    expect(blockedAdmin?.status).toBe(404);

    const rootRedirect = resolveHostRouting(req("https://xensyismesupply.web.id/"));
    expect(rootRedirect?.status).toBe(302);
    expect(rootRedirect?.headers.get("location")).toBe("https://download.xensyismesupply.web.id/");

    expect(resolveHostRouting(req("https://xensyismesupply.web.id/api/public/c/bootstrap"))).toBeNull();
    expect(resolveHostRouting(req("https://xensyismesupply.web.id/tools/nf-xen"))).toBeNull();
    expect(resolveHostRouting(req("https://xensyismesupply.web.id/gift/GIFT-1234567890AB"))).toBeNull();
  });
});
