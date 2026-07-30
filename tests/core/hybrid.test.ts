import { describe, expect, it } from "vitest";

import { BAT_DEFAULTS, createBatOptimizer } from "../../src/core/bat";
import { ACKLEY, HIMMELBLAU, RASTRIGIN, ROSENBROCK, SPHERE } from "../../src/core/functions";
import type { BenchmarkFunction } from "../../src/core/functions";
import { HYBRID_DEFAULTS, createHybridOptimizer, hybridStepBudget } from "../../src/core/hybrid";
import type { HybridParams } from "../../src/core/hybrid";
import { createObjective } from "../../src/core/objective";
import { createRng } from "../../src/core/rng";
import type { Optimizer, OptimizerState } from "../../src/core/types";

const SEED = 42;

/** The evaluations plain Bat spends in a 250-iteration run: 25 bats × 251. */
const BUDGET = 6275;

const build = (fn: BenchmarkFunction = RASTRIGIN, overrides: Partial<HybridParams> = {}, seed = SEED) =>
  createHybridOptimizer(
    createObjective(fn),
    { ...HYBRID_DEFAULTS, ...overrides },
    createRng(seed),
  );

const run = (optimizer: Optimizer, steps: number): OptimizerState[] => {
  const states: OptimizerState[] = [optimizer.state];
  for (let i = 0; i < steps; i += 1) {
    states.push(optimizer.step());
  }
  return states;
};

/** Runs any optimizer until the shared evaluation budget is gone. The only fair comparison. */
const toBudget = (optimizer: Optimizer, budget: number): number => {
  let guard = 0;
  while (optimizer.state.evaluations < budget && !optimizer.state.done && guard < 100_000) {
    optimizer.step();
    guard += 1;
  }
  return optimizer.state.best.value;
};

const uncapped = <T extends { maxIterations: number }>(params: T): T => ({
  ...params,
  maxIterations: 100_000,
});

describe("composition", () => {
  it("starts as a swarm, with no triangle yet", () => {
    const state = build().state;
    expect(state.optimizer).toBe("hybrid");
    expect(state.agents).toHaveLength(BAT_DEFAULTS.populationSize);
    expect(state.simplex).toBeNull();
    expect(state.evaluations).toBe(BAT_DEFAULTS.populationSize);
  });

  it("refuses a schedule that would never refine", () => {
    expect(() => build(SPHERE, { refineEvery: 0 })).toThrow(/refineEvery/);
    expect(() => build(SPHERE, { refineSteps: 0 })).toThrow(/refineSteps/);
  });

  it("replays an identical run from the same seed", () => {
    expect(JSON.stringify(run(build(), 200))).toBe(JSON.stringify(run(build(), 200)));
  });
});

describe("the refinement schedule", () => {
  it("opens a simplex on exactly the swarm iterations it promised", () => {
    const every = HYBRID_DEFAULTS.refineEvery;
    const optimizer = build(RASTRIGIN, { bat: uncapped(BAT_DEFAULTS) });

    let swarmIterations = 0;
    const opened: number[] = [];
    const lengths: number[] = [];
    let running = 0;
    let previousHadSimplex = false;

    for (let i = 0; i < 400; i += 1) {
      const state = optimizer.step();
      const hasSimplex = state.simplex !== null;

      // The step that opens the triangle is itself a swarm iteration — it advanced the bats and
      // then noticed the schedule was due — so it counts before the opening is recorded.
      if (state.phase.id.startsWith("bat-") || state.phase.id === "hybrid-refine-open") {
        swarmIterations += 1;
      }

      if (hasSimplex && !previousHadSimplex) {
        opened.push(swarmIterations);
        running = 0;
      }
      if (hasSimplex) {
        running += 1;
      }
      if (!hasSimplex && previousHadSimplex) {
        lengths.push(running);
      }
      previousHadSimplex = hasSimplex;
    }

    expect(opened.length).toBeGreaterThan(2);
    expect(opened).toEqual(opened.map((_, index) => (index + 1) * every));

    // Each refinement runs for its full allowance: the opening step plus the steps that follow.
    expect(lengths.length).toBeGreaterThan(1);
    for (const length of lengths) {
      expect(length).toBeLessThanOrEqual(HYBRID_DEFAULTS.refineSteps + 1);
    }
  });

  it("closes the triangle again when the refinement ends", () => {
    const optimizer = build(RASTRIGIN, { bat: uncapped(BAT_DEFAULTS) });
    let sawOpen = false;
    let sawClose = false;

    for (let i = 0; i < 400; i += 1) {
      const state = optimizer.step();
      if (state.simplex) sawOpen = true;
      if (sawOpen && !state.simplex) sawClose = true;
    }

    expect(sawOpen).toBe(true);
    expect(sawClose).toBe(true);
  });

  it("holds the swarm still while the simplex works", () => {
    // If the bats moved during a refinement the animation would be showing two things at once
    // and the evaluation accounting would stop meaning anything.
    const optimizer = build(RASTRIGIN, { bat: uncapped(BAT_DEFAULTS) });
    let previous = optimizer.state;
    const moved: string[] = [];

    for (let i = 0; i < 400; i += 1) {
      const state = optimizer.step();
      if (previous.simplex && state.simplex) {
        const before = JSON.stringify(previous.agents);
        const after = JSON.stringify(state.agents);
        if (before !== after) {
          moved.push(`iteration ${state.iteration}`);
        }
      }
      previous = state;
    }

    expect(moved).toEqual([]);
  });

  it("reports a step budget a run spends but never exceeds", () => {
    const budget = hybridStepBudget(HYBRID_DEFAULTS);
    // Tolerance put out of reach, because a run that succeeds stops early and would say nothing
    // about the budget. That is not hypothetical: the first version of this test failed because
    // the hybrid solved Rastrigin and finished at step 249 instead of spending its allowance.
    const optimizer = build(RASTRIGIN, { bat: { ...BAT_DEFAULTS, tolerance: -1 } });

    for (let i = 0; i < budget * 2 && !optimizer.state.done; i += 1) {
      optimizer.step();
    }

    expect(optimizer.state.done).toBe(true);
    expect(optimizer.state.iteration).toBeLessThanOrEqual(budget);

    // Comfortably under, and that is correct rather than sloppy: a refinement stops the moment
    // its simplex collapses, which at this size happens in about fourteen steps of the
    // twenty-five it is allowed. The budget is a ceiling, not a prediction.
    expect(optimizer.state.iteration).toBeGreaterThan(budget * 0.5);
    expect(optimizer.state.iteration).toBeLessThan(budget * 0.95);
  });

  it("stops early when the refinement finds the answer", () => {
    const optimizer = build(SPHERE, { bat: uncapped(BAT_DEFAULTS) });
    for (let i = 0; i < 5000 && !optimizer.state.done; i += 1) {
      optimizer.step();
    }
    expect(optimizer.state.reason).toBe("tolerance");
    expect(optimizer.state.best.value).toBeLessThanOrEqual(BAT_DEFAULTS.tolerance);
  });
});

describe("the evaluation counter", () => {
  it("charges the local search to the same account as the swarm", () => {
    // The whole comparison rests on this. A refinement that did not cost anything would make the
    // hybrid look free, and it is not.
    const optimizer = build(RASTRIGIN, { bat: uncapped(BAT_DEFAULTS) });
    let spentOnSimplex = 0;
    let previous = optimizer.state;

    for (let i = 0; i < 400; i += 1) {
      const state = optimizer.step();
      if (state.simplex || previous.simplex) {
        spentOnSimplex += state.evaluations - previous.evaluations;
      }
      previous = state;
    }

    expect(spentOnSimplex).toBeGreaterThan(0);
    expect(optimizer.state.evaluations).toBeGreaterThan(spentOnSimplex);
  });

  it("spends only a small slice of the budget on refinement", () => {
    // Worth pinning down because it is the headline: a few percent of the evaluations, spent on
    // local search, is what buys the improvement.
    const optimizer = build(RASTRIGIN, { bat: uncapped(BAT_DEFAULTS) });
    let onSimplex = 0;
    let previous = optimizer.state;

    while (optimizer.state.evaluations < BUDGET && !optimizer.state.done) {
      const state = optimizer.step();
      if (state.simplex || previous.simplex) {
        onSimplex += state.evaluations - previous.evaluations;
      }
      previous = state;
    }

    const share = onSimplex / optimizer.state.evaluations;
    expect(share).toBeGreaterThan(0.01);
    expect(share).toBeLessThan(0.2);
  });
});

describe("monotonicity and bounds", () => {
  it("never lets the best value get worse", () => {
    const regressions: string[] = [];
    for (const fn of [SPHERE, ROSENBROCK, RASTRIGIN, ACKLEY, HIMMELBLAU]) {
      const states = run(build(fn, { bat: uncapped(BAT_DEFAULTS) }), 300);
      for (let i = 1; i < states.length; i += 1) {
        const before = states[i - 1];
        const after = states[i];
        if (before && after && after.best.value > before.best.value) {
          regressions.push(`${fn.name} step ${after.iteration}`);
        }
      }
    }
    expect(regressions).toEqual([]);
  });

  it("keeps every bat and every vertex inside the domain", () => {
    const escapes: string[] = [];
    for (const fn of [RASTRIGIN, ROSENBROCK]) {
      const outside = (v: number) => v < fn.domain.min || v > fn.domain.max;
      for (const state of run(build(fn, { bat: uncapped(BAT_DEFAULTS) }), 300)) {
        for (const point of [...state.agents, ...(state.simplex ?? []), state.best]) {
          if (outside(point.x) || outside(point.y)) {
            escapes.push(`${fn.name} step ${state.iteration}: (${point.x}, ${point.y})`);
          }
        }
      }
    }
    expect(escapes).toEqual([]);
  });
});

describe("does it actually earn its keep?", () => {
  /** Best value each algorithm reaches on the same function, seed and evaluation budget. */
  const duel = (fn: BenchmarkFunction, seed: number) => ({
    bat: toBudget(
      createBatOptimizer(createObjective(fn), uncapped(BAT_DEFAULTS), createRng(seed)),
      BUDGET,
    ),
    hybrid: toBudget(
      createHybridOptimizer(
        createObjective(fn),
        { ...HYBRID_DEFAULTS, bat: uncapped(BAT_DEFAULTS) },
        createRng(seed),
      ),
      BUDGET,
    ),
  });

  it("beats plain Bat on every seed of Sphere, Rosenbrock, Ackley and Himmelblau", () => {
    const losses: string[] = [];
    for (const fn of [SPHERE, ROSENBROCK, ACKLEY, HIMMELBLAU]) {
      for (let seed = 1; seed <= 12; seed += 1) {
        const { bat, hybrid } = duel(fn, seed);
        if (hybrid >= bat) {
          losses.push(`${fn.name} seed ${seed}: hybrid ${hybrid} vs bat ${bat}`);
        }
      }
    }
    expect(losses).toEqual([]);
  });

  it("solves Ackley, which the swarm alone never does", () => {
    let hybridSolved = 0;
    let batSolved = 0;
    for (let seed = 1; seed <= 12; seed += 1) {
      const { bat, hybrid } = duel(ACKLEY, seed);
      if (hybrid < 1e-3) hybridSolved += 1;
      if (bat < 1e-3) batSolved += 1;
    }
    expect(hybridSolved).toBe(12);
    expect(batSolved).toBe(0);
  });

  it("reaches Rastrigin's true optimum on runs where the swarm alone never gets there", () => {
    // The honest result. Plain Bat converges onto a lattice minimum next to the answer and
    // polishes nothing; the hybrid sometimes lands on the real thing. See the sibling test for
    // what it does *not* do.
    let hybridSolved = 0;
    let batSolved = 0;
    for (let seed = 1; seed <= 20; seed += 1) {
      const { bat, hybrid } = duel(RASTRIGIN, seed);
      if (hybrid < 1e-3) hybridSolved += 1;
      if (bat < 1e-3) batSolved += 1;
    }
    expect(batSolved).toBe(0);
    expect(hybridSolved).toBeGreaterThanOrEqual(4);
  });

  it("does NOT reliably beat plain Bat on Rastrigin, and that is not a bug", () => {
    // Pinning the limitation so nobody has to rediscover it. The swarm fails on Rastrigin by
    // converging prematurely onto the wrong dimple, and a local search cannot undo that — it
    // polishes whichever dimple it is handed. When the hybrid does lock onto a wrong one it locks
    // on harder than plain Bat, so its average comes out slightly worse even though it wins more
    // runs than it loses. The claim "the hybrid always wins" would be false, and this test says so.
    let hybridBetter = 0;
    let batTotal = 0;
    let hybridTotal = 0;

    for (let seed = 1; seed <= 20; seed += 1) {
      const { bat, hybrid } = duel(RASTRIGIN, seed);
      if (hybrid < bat) hybridBetter += 1;
      batTotal += bat;
      hybridTotal += hybrid;
    }

    expect(hybridBetter).toBeGreaterThan(10);
    expect(hybridBetter).toBeLessThan(20);
    expect(hybridTotal / 20).toBeGreaterThan(0.3);
  });
});

describe("the narrator's vocabulary", () => {
  it("announces the local search opening, and says whether it paid off", () => {
    const optimizer = build(RASTRIGIN, { bat: uncapped(BAT_DEFAULTS) });
    const seen = new Set<string>();

    for (let i = 0; i < 400; i += 1) {
      seen.add(optimizer.step().phase.id);
    }

    expect(seen.has("hybrid-refine-open")).toBe(true);
    expect(seen.has("hybrid-adopted") || seen.has("hybrid-rejected")).toBe(true);
    // The swarm's own vocabulary passes through untouched rather than being re-narrated.
    expect([...seen].some((id) => id.startsWith("bat-"))).toBe(true);
    expect([...seen].some((id) => id.startsWith("nm-"))).toBe(true);
  });
});
