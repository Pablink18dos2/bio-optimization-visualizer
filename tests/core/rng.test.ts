import { describe, expect, it } from "vitest";

import { createRng } from "../../src/core/rng";

const draw = (seed: number, count: number): number[] => {
  const rng = createRng(seed);
  return Array.from({ length: count }, () => rng.next());
};

describe("createRng", () => {
  it("produces an identical sequence for the same seed", () => {
    expect(draw(42, 200)).toEqual(draw(42, 200));
  });

  it("produces a different sequence for a different seed", () => {
    expect(draw(42, 200)).not.toEqual(draw(43, 200));
  });

  it("gives each generator its own state", () => {
    // Two runs of the app must not interfere just because they share a seed.
    const a = createRng(7);
    const b = createRng(7);

    a.next();
    a.next();

    expect(b.next()).toBe(createRng(7).next());
  });

  it("stays inside [0, 1)", () => {
    for (const value of draw(1234, 5000)) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });

  it("works with awkward seeds", () => {
    // Seed 0 leaves the state at zero before the first advance, and the seed field is an
    // int32, so a negative seed has to survive the round trip.
    for (const seed of [0, -1, -2147483648, 2147483647]) {
      const values = draw(seed, 50);
      expect(new Set(values).size).toBeGreaterThan(40);
    }
  });

  it("is roughly uniform", () => {
    // Not a statistics test — a tripwire. A generator stuck in a corner of the range would
    // silently bias every algorithm built on it.
    const values = draw(99, 20000);
    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    expect(mean).toBeGreaterThan(0.48);
    expect(mean).toBeLessThan(0.52);

    const buckets = new Array<number>(10).fill(0);
    for (const value of values) {
      const bucket = Math.floor(value * 10);
      buckets[bucket] = (buckets[bucket] ?? 0) + 1;
    }
    for (const count of buckets) {
      expect(count).toBeGreaterThan(1500);
    }
  });
});

describe("between", () => {
  it("stays inside [min, max)", () => {
    const rng = createRng(2024);
    for (let i = 0; i < 5000; i += 1) {
      const value = rng.between(-5.12, 5.12);
      expect(value).toBeGreaterThanOrEqual(-5.12);
      expect(value).toBeLessThan(5.12);
    }
  });

  it("collapses to the bound when the range is empty", () => {
    const rng = createRng(3);
    expect(rng.between(2.5, 2.5)).toBe(2.5);
  });

  it("handles a reversed range without hanging", () => {
    const rng = createRng(4);
    const value = rng.between(1, -1);
    expect(value).toBeGreaterThan(-1);
    expect(value).toBeLessThanOrEqual(1);
  });
});
