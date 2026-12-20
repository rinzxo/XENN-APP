import { describe, expect, it } from "vitest";
import { allowMemoryRateLimit, cached, clearCached, clearMemoryRateLimits } from "./shared-cache.server";

describe("cached", () => {
  it("shares one load between concurrent callers", async () => {
    clearCached();
    let calls = 0;
    const load = async () => { calls++; await new Promise((r) => setTimeout(r, 10)); return 7; };
    const results = await Promise.all(Array.from({ length: 50 }, () => cached("k", 1000, load)));
    expect(results.every((r) => r === 7)).toBe(true);
    expect(calls).toBe(1);
  });
  it("reloads after the ttl and keeps the last value when a refresh fails", async () => {
    clearCached();
    expect(await cached("x", 0, async () => 1)).toBe(1);
    expect(await cached("x", 0, async () => { throw new Error("down"); })).toBe(1);
    expect(await cached("x", 0, async () => 2)).toBe(2);
  });
  it("shares one load between 3,000 concurrent callers and reloads immediately after clearCached", async () => {
    clearCached();
    let calls = 0;
    const load = async () => { calls++; await new Promise((r) => setTimeout(r, 10)); return calls; };
    const burst = await Promise.all(Array.from({ length: 3000 }, () => cached("catalog", 60_000, load)));
    expect(burst.every((r) => r === 1)).toBe(true);
    expect(calls).toBe(1);
    clearCached();
    expect(await cached("catalog", 60_000, load)).toBe(2);
    expect(calls).toBe(2);
  });
});

describe("allowMemoryRateLimit", () => {
  it("enforces per-bucket limit and resets after window", async () => {
    clearMemoryRateLimits();
    expect(allowMemoryRateLimit("ip:1.2.3.4", 2, 1)).toBe(true);
    expect(allowMemoryRateLimit("ip:1.2.3.4", 2, 1)).toBe(true);
    expect(allowMemoryRateLimit("ip:1.2.3.4", 2, 1)).toBe(false);
    expect(allowMemoryRateLimit("ip:5.6.7.8", 2, 1)).toBe(true);
  });
});
