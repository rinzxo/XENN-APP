import { describe, expect, it } from "vitest";
import { cached, clearCached } from "./shared-cache.server";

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
});
