import { describe, expect, it } from "vitest";

import {
  ACKLEY,
  BENCHMARKS,
  HIMMELBLAU,
  RASTRIGIN,
  ROSENBROCK,
  SPHERE,
  getBenchmark,
} from "../../src/core/functions";
import type { BenchmarkId } from "../../src/core/functions";

describe.each(BENCHMARKS.map((fn) => [fn.name, fn] as const))("%s", (_name, fn) => {
  it("reaches its stated optimal value at every stated optimum", () => {
    for (const optimum of fn.optima) {
      expect(fn.evaluate(optimum.x, optimum.y)).toBeCloseTo(fn.optimalValue, 6);
    }
  });

  it("really is a minimum — every direction out of it climbs", () => {
    // The value at the optimum is the reference, not `optimalValue`: several of these have
    // irrational coordinates stored rounded, so their floor sits a hair above the stated value.
    //
    // The radius scales with the domain. A fixed 0.05 is a reasonable probe on Sphere's ten-unit
    // domain and proves nothing at all on Schwefel's thousand.
    const radius = (fn.domain.max - fn.domain.min) * 0.005;
    for (const optimum of fn.optima) {
      const floor = fn.evaluate(optimum.x, optimum.y);
      for (let step = 0; step < 8; step += 1) {
        const angle = (step / 8) * 2 * Math.PI;
        const value = fn.evaluate(
          optimum.x + radius * Math.cos(angle),
          optimum.y + radius * Math.sin(angle),
        );
        expect(value).toBeGreaterThan(floor);
      }
    }
  });

  it("has a square domain that contains all of its optima", () => {
    expect(fn.domain.min).toBeLessThan(fn.domain.max);
    for (const optimum of fn.optima) {
      expect(optimum.x).toBeGreaterThanOrEqual(fn.domain.min);
      expect(optimum.x).toBeLessThanOrEqual(fn.domain.max);
      expect(optimum.y).toBeGreaterThanOrEqual(fn.domain.min);
      expect(optimum.y).toBeLessThanOrEqual(fn.domain.max);
    }
  });

  it("is finite across its domain", () => {
    // A NaN anywhere would paint a hole in the heatmap and poison every comparison after it.
    // Collected and asserted once so the sweep stays cheap and names the offending point.
    const steps = 40;
    const span = fn.domain.max - fn.domain.min;
    const broken: string[] = [];

    for (let i = 0; i <= steps; i += 1) {
      for (let j = 0; j <= steps; j += 1) {
        const x = fn.domain.min + (span * i) / steps;
        const y = fn.domain.min + (span * j) / steps;
        const value = fn.evaluate(x, y);
        if (!Number.isFinite(value)) {
          broken.push(`(${x}, ${y}) = ${value}`);
        }
      }
    }

    expect(broken).toEqual([]);
  });

  it("carries a description and a name", () => {
    expect(fn.name.length).toBeGreaterThan(0);
    expect(fn.description.length).toBeGreaterThan(20);
  });
});

describe("individual shapes", () => {
  it("sphere is symmetric about both axes", () => {
    expect(SPHERE.evaluate(-1.5, 2.5)).toBeCloseTo(SPHERE.evaluate(1.5, -2.5), 12);
  });

  it("rosenbrock's valley floor is far cheaper than its walls", () => {
    // (0.5, 0.25) sits on the parabola y = x^2, so only the (1 - x)^2 term is left.
    const onFloor = ROSENBROCK.evaluate(0.5, 0.25);
    const offFloor = ROSENBROCK.evaluate(0.5, 1.25);
    expect(onFloor).toBeCloseTo(0.25, 12);
    expect(offFloor).toBeGreaterThan(onFloor * 100);
  });

  it("rastrigin has a local minimum at every integer lattice point", () => {
    // This is what defeats a pure local search, so it is worth pinning down.
    expect(RASTRIGIN.evaluate(1, 0)).toBeCloseTo(1, 12);
    expect(RASTRIGIN.evaluate(2, 2)).toBeCloseTo(8, 12);
    expect(RASTRIGIN.evaluate(1.5, 0)).toBeGreaterThan(RASTRIGIN.evaluate(1, 0));
  });

  it("ackley rewards walking away from its own optimum", () => {
    // The trap, made concrete: the ring of local minima near x = 0.95 sits *below* a point
    // twice as close to the true answer, so a downhill searcher at x = 0.5 leaves.
    expect(ACKLEY.evaluate(0.95, 0)).toBeLessThan(ACKLEY.evaluate(0.5, 0));
  });

  it("ackley ripples into a local minimum near every integer", () => {
    const step = 0.005;
    let minima = 0;
    for (let x = 0.2; x < 5; x += step) {
      const here = ACKLEY.evaluate(x, 0);
      if (here < ACKLEY.evaluate(x - step, 0) && here < ACKLEY.evaluate(x + step, 0)) {
        minima += 1;
      }
    }
    expect(minima).toBeGreaterThanOrEqual(4);
  });

  it("ackley hides its global minimum in a narrow hole", () => {
    // A quarter of a unit out of a 10-unit domain and the value has already climbed clear of
    // the floor. Nothing points at the hole until you are inside it.
    expect(ACKLEY.evaluate(0, 0)).toBeCloseTo(0, 12);
    expect(ACKLEY.evaluate(0.25, 0)).toBeGreaterThan(1.5);
  });

  it("himmelblau has four minima of equal depth", () => {
    expect(HIMMELBLAU.optima).toHaveLength(4);
    for (const optimum of HIMMELBLAU.optima) {
      expect(HIMMELBLAU.evaluate(optimum.x, optimum.y)).toBeLessThan(1e-6);
    }
  });

  it("every other function has exactly one minimum", () => {
    for (const fn of [SPHERE, ROSENBROCK, RASTRIGIN, ACKLEY]) {
      expect(fn.optima).toHaveLength(1);
    }
  });
});

describe("the catalogue", () => {
  it("holds every terrain, ordered easiest first", () => {
    expect(BENCHMARKS.map((fn) => fn.id)).toEqual([
      "sphere",
      "camel",
      "beale",
      "rosenbrock",
      "himmelblau",
      "cross-in-tray",
      "griewank",
      "rastrigin",
      "ackley",
      "easom",
      "schwefel",
    ]);
  });

  it("gives every terrain a distinct id and name", () => {
    expect(new Set(BENCHMARKS.map((fn) => fn.id)).size).toBe(BENCHMARKS.length);
    expect(new Set(BENCHMARKS.map((fn) => fn.name)).size).toBe(BENCHMARKS.length);
  });

  it("does not assume every minimum is zero", () => {
    // Three of them are not, and the app has to keep working from `optimalValue` rather than
    // from a hardcoded zero. Schwefel's is the subtle one: the literature's 0 is rounding.
    const nonZero = BENCHMARKS.filter((fn) => fn.optimalValue !== 0);
    expect(nonZero.map((fn) => fn.id).sort()).toEqual(["cross-in-tray", "easom", "schwefel"]);
  });

  it("looks a function up by its id", () => {
    for (const fn of BENCHMARKS) {
      expect(getBenchmark(fn.id)).toBe(fn);
    }
  });

  it("refuses an unknown id instead of returning undefined", () => {
    expect(() => getBenchmark("gradient descent" as BenchmarkId)).toThrow(/unknown benchmark/i);
  });
});
