import { describe, expect, it } from "vitest";
import { Limiter, Recent } from "@/lib/limits";

describe("what the server remembers", () => {
  it("keeps only the newest pictures, and the ones still asked for", () => {
    const recent = new Recent<number>(3);
    for (const [index, key] of ["a", "b", "c"].entries()) recent.set(key, index);
    expect(recent.get("a")).toBe(0);
    recent.set("d", 3);
    expect(recent.size).toBe(3);
    expect(recent.get("b")).toBeUndefined();
    expect([recent.get("a"), recent.get("c"), recent.get("d")]).toEqual([0, 2, 3]);
    for (let i = 0; i < 1000; i++) recent.set(`junk${i}`, i);
    expect(recent.size).toBe(3);
  });

  it("stops one address after its share, and lets it back in later", () => {
    const limiter = new Limiter(3, 60_000);
    expect([1, 2, 3].map(() => limiter.wait("1.1.1.1", 1000))).toEqual([0, 0, 0]);
    expect(limiter.wait("1.1.1.1", 1000)).toBe(60);
    expect(limiter.wait("1.1.1.1", 31_000)).toBe(30);
    expect(limiter.wait("2.2.2.2", 31_000)).toBe(0);
    expect(limiter.wait("1.1.1.1", 61_000)).toBe(0);
  });

  it("never holds more addresses than its cap, and drops the ones whose time is over", () => {
    const limiter = new Limiter(1, 60_000, 50);
    for (let i = 0; i < 5000; i++) limiter.wait(`10.0.${i >> 8}.${i & 255}`, 1000 + i);
    expect(limiter.size).toBe(50);
    limiter.wait("late", 10 * 60_000);
    expect(limiter.size).toBe(1);
  });
});
