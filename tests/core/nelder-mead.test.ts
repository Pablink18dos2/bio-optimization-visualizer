import { describe, expect, it } from "vitest";

import { HIMMELBLAU, RASTRIGIN, ROSENBROCK, SPHERE } from "../../src/core/functions";
import type { BenchmarkFunction } from "../../src/core/functions";
import { NELDER_MEAD_DEFAULTS, createNelderMeadOptimizer } from "../../src/core/nelder-mead";
import type { NelderMeadParams } from "../../src/core/nelder-mead";
import { createObjective } from "../../src/core/objective";
import { createRng } from "../../src/core/rng";
import type { Evaluated, Optimizer, OptimizerState } from "../../src/core/types";

const SEED = 42;

const build = (
  fn: BenchmarkFunction = SPHERE,
  overrides: Partial<NelderMeadParams> = {},
  start?: { x: number; y: number },
  seed = SEED,
): Optimizer =>
  createNelderMeadOptimizer(
    createObjective(fn),
    { ...NELDER_MEAD_DEFAULTS, ...overrides },
    createRng(seed),
    start,
  );

const run = (optimizer: Optimizer, steps: number): OptimizerState[] => {
  const states: OptimizerState[] = [optimizer.state];
  for (let i = 0; i < steps; i += 1) {
    states.push(optimizer.step());
  }
  return states;
};

const simplexOf = (state: OptimizerState): readonly Evaluated[] => {
  expect(state.simplex).not.toBeNull();
  return state.simplex ?? [];
};

const same = (a: Evaluated, b: Evaluated): boolean =>
  Math.abs(a.x - b.x) < 1e-12 && Math.abs(a.y - b.y) < 1e-12;

describe("the initial state", () => {
  it("starts with a triangle of three evaluated points", () => {
    const state = build().state;
    expect(state.iteration).toBe(0);
    expect(simplexOf(state)).toHaveLength(3);
    expect(state.evaluations).toBe(3);
    expect(state.optimizer).toBe("nelder-mead");
  });

  it("has no population — that belongs to the Bat Algorithm", () => {
    expect(build().state.agents).toEqual([]);
  });

  it("builds its triangle around the point it was given", () => {
    const state = build(SPHERE, {}, { x: 2, y: -1 }).state;
    const vertices = simplexOf(state);
    const side = NELDER_MEAD_DEFAULTS.initialSimplexSize * (5.12 - -5.12);

    expect(vertices.some((v) => v.x === 2 && v.y === -1)).toBe(true);
    expect(vertices.some((v) => Math.abs(v.x - (2 + side)) < 1e-12 && v.y === -1)).toBe(true);
    expect(vertices.some((v) => v.x === 2 && Math.abs(v.y - (-1 + side)) < 1e-12)).toBe(true);
  });

  it("keeps a triangle with area when it starts in a corner", () => {
    // Offsetting blindly outward would clamp two vertices onto the wall and onto each other,
    // leaving a degenerate simplex that can never reflect anywhere.
    const state = build(SPHERE, {}, { x: 5.12, y: 5.12 }).state;
    const [a, b, c] = simplexOf(state);
    expect(a && b && c).toBeTruthy();
    if (a && b && c) {
      const area = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y)) / 2;
      expect(area).toBeGreaterThan(0.1);
    }
  });

  it("orders the triangle best first", () => {
    const vertices = simplexOf(build(RASTRIGIN).state);
    expect(vertices[0]?.value).toBeLessThanOrEqual(vertices[1]?.value ?? Infinity);
    expect(vertices[1]?.value).toBeLessThanOrEqual(vertices[2]?.value ?? Infinity);
  });

  it("refuses parameters that would break the geometry", () => {
    expect(() => build(SPHERE, { expansion: 1 })).toThrow(/Expansion must exceed 1/);
    expect(() => build(SPHERE, { contraction: 1.5 })).toThrow(/Contraction must be between/);
  });
});

describe("the operation it reports is the operation it performed", () => {
  // The narrator's credibility rests entirely on this: reconstruct each move from the previous
  // triangle and check the new vertex landed where the named operation says it should.
  it("puts the new vertex exactly where the named move would put it", () => {
    const p = NELDER_MEAD_DEFAULTS;
    const checked = new Set<string>();
    const wrong: string[] = [];

    for (const fn of [SPHERE, ROSENBROCK, RASTRIGIN, HIMMELBLAU]) {
      for (let seed = 1; seed <= 12; seed += 1) {
        const states = run(build(fn, { maxIterations: 120 }, undefined, seed), 120);

        for (let i = 1; i < states.length; i += 1) {
          const before = states[i - 1];
          const after = states[i];
          if (!before || !after || after.iteration === before.iteration) {
            continue;
          }

          const old = simplexOf(before);
          const next = simplexOf(after);
          const [best, second, worst] = old;
          if (!best || !second || !worst) {
            continue;
          }

          const cx = (best.x + second.x) / 2;
          const cy = (best.y + second.y) / 2;
          const reflected = { x: cx + p.reflection * (cx - worst.x), y: cy + p.reflection * (cy - worst.y) };

          const expected: Record<string, { x: number; y: number }> = {
            "nm-reflection": reflected,
            "nm-expansion": {
              x: cx + p.expansion * (reflected.x - cx),
              y: cy + p.expansion * (reflected.y - cy),
            },
            "nm-contraction-outside": {
              x: cx + p.contraction * (reflected.x - cx),
              y: cy + p.contraction * (reflected.y - cy),
            },
            "nm-contraction-inside": {
              x: cx + p.contraction * (worst.x - cx),
              y: cy + p.contraction * (worst.y - cy),
            },
          };

          const id = after.phase.id;
          checked.add(id);

          if (id === "nm-shrink") {
            // Both non-best vertices pulled toward the best; the best itself did not move.
            const moved = next.filter((v) => !same(v, best));
            if (moved.length !== 2 || !next.some((v) => same(v, best))) {
              wrong.push(`${fn.name} seed ${seed} it ${after.iteration}: shrink kept ${moved.length} old vertices`);
            }
            continue;
          }

          const target = expected[id];
          if (!target) {
            wrong.push(`${fn.name} seed ${seed} it ${after.iteration}: unknown phase ${id}`);
            continue;
          }

          // A move that ran into the domain wall gets clamped, so its landing point is
          // legitimately not where the arithmetic says. Those iterations are skipped.
          const clamped =
            target.x < fn.domain.min ||
            target.x > fn.domain.max ||
            target.y < fn.domain.min ||
            target.y > fn.domain.max;
          if (clamped) {
            continue;
          }

          const landed = next.find((v) => !old.some((o) => same(o, v)));
          if (!landed) {
            wrong.push(`${fn.name} seed ${seed} it ${after.iteration}: ${id} produced no new vertex`);
          } else if (Math.hypot(landed.x - target.x, landed.y - target.y) > 1e-9) {
            wrong.push(
              `${fn.name} seed ${seed} it ${after.iteration}: ${id} landed at ` +
                `(${landed.x}, ${landed.y}), expected (${target.x}, ${target.y})`,
            );
          }
        }
      }
    }

    expect(wrong).toEqual([]);
    // A pass that never exercised expansion or shrink would prove very little.
    expect([...checked].sort()).toEqual([
      "nm-contraction-inside",
      "nm-contraction-outside",
      "nm-expansion",
      "nm-reflection",
      "nm-shrink",
    ]);
  });
});

describe("the evaluation counter", () => {
  it("charges exactly what each move costs", () => {
    // Every iteration pays for the reflection. A stretch or a squeeze adds one more; a shrink
    // adds two. The subtle one: a *kept reflection* costs two rather than one whenever it beat
    // the previous best vertex, because that is the case where an expansion was tried and then
    // discarded. The phase id alone cannot tell those apart, so the previous best decides.
    const wrong: string[] = [];

    for (const fn of [ROSENBROCK, RASTRIGIN, HIMMELBLAU]) {
      const optimizer = build(fn, { maxIterations: 200 });
      let previous = optimizer.state;

      for (let i = 0; i < 200 && !optimizer.state.done; i += 1) {
        const state = optimizer.step();
        const spent = state.evaluations - previous.evaluations;

        let expected: number;
        switch (state.phase.id) {
          case "nm-reflection":
            expected = state.best.value < previous.best.value ? 2 : 1;
            break;
          case "nm-shrink":
            expected = 4;
            break;
          default:
            expected = 2;
        }

        if (spent !== expected) {
          wrong.push(
            `${fn.name} iteration ${state.iteration}: ${state.phase.id} spent ${spent}, expected ${expected}`,
          );
        }
        previous = state;
      }
    }

    expect(wrong).toEqual([]);
  });

  it("costs far less per iteration than a swarm does", () => {
    // The reason iterations are the wrong currency and evaluations are the right one.
    const optimizer = build(SPHERE, { maxIterations: 40 });
    run(optimizer, 40);
    expect(optimizer.state.evaluations).toBeLessThan(120);
  });
});

describe("monotonicity and bounds", () => {
  it("never lets the best vertex get worse", () => {
    const regressions: string[] = [];
    for (const fn of [SPHERE, ROSENBROCK, RASTRIGIN, HIMMELBLAU]) {
      const states = run(build(fn, { maxIterations: 200 }), 200);
      for (let i = 1; i < states.length; i += 1) {
        const before = states[i - 1];
        const after = states[i];
        if (before && after && after.best.value > before.best.value) {
          regressions.push(`${fn.name} it ${after.iteration}: ${before.best.value} -> ${after.best.value}`);
        }
      }
    }
    expect(regressions).toEqual([]);
  });

  it("keeps every vertex inside the domain", () => {
    const escapes: string[] = [];
    for (const fn of [SPHERE, ROSENBROCK, RASTRIGIN, HIMMELBLAU]) {
      for (const state of run(build(fn, { maxIterations: 200 }), 200)) {
        for (const point of simplexOf(state)) {
          if (
            point.x < fn.domain.min ||
            point.x > fn.domain.max ||
            point.y < fn.domain.min ||
            point.y > fn.domain.max
          ) {
            escapes.push(`${fn.name} it ${state.iteration}: (${point.x}, ${point.y})`);
          }
        }
      }
    }
    expect(escapes).toEqual([]);
  });
});

describe("what it is good at", () => {
  it("solves Sphere in a handful of iterations", () => {
    const optimizer = build(SPHERE, { maxIterations: 200 });
    run(optimizer, 200);
    expect(optimizer.state.best.value).toBeLessThan(1e-6);
    expect(optimizer.state.iteration).toBeLessThan(120);
  });

  it("follows Rosenbrock's valley to the bottom, which the swarm could not", () => {
    // The Bat Algorithm reached 3.7e-5 on Rosenbrock after 250 iterations and 6275 evaluations.
    // Nelder-Mead should do better on a fraction of the budget.
    const optimizer = build(ROSENBROCK, { maxIterations: 300 });
    run(optimizer, 300);
    expect(optimizer.state.best.value).toBeLessThan(1e-6);
    expect(optimizer.state.evaluations).toBeLessThan(600);
  });
});

describe("what it is bad at — the reason the hybrid exists", () => {
  it("walks into whichever dimple of Rastrigin it started nearest and stops there", () => {
    // Started at (3.1, 2.1), the nearest local minimum is (3, 2) with a value of 13, and the
    // global optimum at the origin is nowhere near. A local search has no way to know.
    const optimizer = build(RASTRIGIN, { maxIterations: 400 }, { x: 3.1, y: 2.1 });
    run(optimizer, 400);

    expect(optimizer.state.best.value).toBeGreaterThan(1);
    expect(Math.hypot(optimizer.state.best.x - 3, optimizer.state.best.y - 2)).toBeLessThan(0.05);
  });

  it("gives up honestly instead of spinning on a dead triangle", () => {
    const optimizer = build(RASTRIGIN, { maxIterations: 5000 }, { x: 3.1, y: 2.1 });
    for (let i = 0; i < 5000 && !optimizer.state.done; i += 1) {
      optimizer.step();
    }

    expect(optimizer.state.reason).toBe("simplex-collapsed");
    expect(optimizer.state.iteration).toBeLessThan(200);
  });

  it("finds only one of Himmelblau's four minima, whichever it started near", () => {
    const found = new Set<string>();
    for (let seed = 1; seed <= 15; seed += 1) {
      const optimizer = build(HIMMELBLAU, { maxIterations: 300 }, undefined, seed);
      run(optimizer, 300);
      const best = optimizer.state.best;
      found.add(`${best.x.toFixed(1)},${best.y.toFixed(1)}`);
    }

    // Different starts land on different minima — proof that the start decides the answer.
    expect(found.size).toBeGreaterThan(1);
  });
});

describe("the narrator's vocabulary", () => {
  it("names the initial state before any iteration has run", () => {
    expect(build().state.phase.id).toBe("nm-init");
  });

  it("names an operation on every iteration, with the numbers it produced", () => {
    const optimizer = build(ROSENBROCK, { maxIterations: 40 });
    const missing: string[] = [];

    for (let i = 0; i < 40 && !optimizer.state.done; i += 1) {
      const state = optimizer.step();
      if (!state.phase.id.startsWith("nm-") || state.phase.detail.length < 40) {
        missing.push(`iteration ${state.iteration}: ${state.phase.id}`);
      }
    }

    expect(missing).toEqual([]);
  });
});
