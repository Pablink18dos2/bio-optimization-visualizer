import { describe, expect, it } from "vitest";

import { BAT_DEFAULTS, createBatOptimizer } from "../../src/core/bat";
import {
  BEE_COLONY_DEFAULTS,
  beeFitness,
  createBeeColonyOptimizer,
} from "../../src/core/bee-colony";
import type { BeeColonyParams } from "../../src/core/bee-colony";
import { ACKLEY, EASOM, HIMMELBLAU, RASTRIGIN, ROSENBROCK, SPHERE } from "../../src/core/functions";
import type { BenchmarkFunction } from "../../src/core/functions";
import { createObjective } from "../../src/core/objective";
import { createRng } from "../../src/core/rng";
import type { Optimizer, OptimizerState } from "../../src/core/types";

const SEED = 42;

const build = (
  fn: BenchmarkFunction = RASTRIGIN,
  overrides: Partial<BeeColonyParams> = {},
  seed = SEED,
): Optimizer =>
  createBeeColonyOptimizer(
    createObjective(fn),
    { ...BEE_COLONY_DEFAULTS, ...overrides },
    createRng(seed),
  );

const run = (optimizer: Optimizer, steps: number): OptimizerState[] => {
  const states: OptimizerState[] = [optimizer.state];
  for (let i = 0; i < steps; i += 1) {
    states.push(optimizer.step());
  }
  return states;
};

describe("the fitness transform", () => {
  it("turns a minimisation objective into something bigger-is-better", () => {
    expect(beeFitness(0)).toBeGreaterThan(beeFitness(1));
    expect(beeFitness(1)).toBeGreaterThan(beeFitness(100));
  });

  it("keeps working below zero, which three of the terrains need", () => {
    // Easom bottoms out at -1 and Cross-in-tray at -2.06. The naive 1/(1+f) would divide by zero
    // at f = -1 and go negative below it, which would corrupt the roulette silently.
    expect(beeFitness(-1)).toBeGreaterThan(beeFitness(0));
    expect(beeFitness(-2.06)).toBeGreaterThan(beeFitness(-1));
    for (const value of [-5, -2.06, -1, -0.5, 0, 0.5, 1, 100, 1e6]) {
      expect(Number.isFinite(beeFitness(value))).toBe(true);
      expect(beeFitness(value)).toBeGreaterThan(0);
    }
  });

  it("is monotone: a better objective is never given a worse ticket", () => {
    let previous = Number.POSITIVE_INFINITY;
    for (let value = -5; value <= 50; value += 0.25) {
      const fitness = beeFitness(value);
      expect(fitness).toBeLessThanOrEqual(previous);
      previous = fitness;
    }
  });
});

describe("the initial state", () => {
  it("starts with one evaluated source per employed bee", () => {
    const state = build().state;
    expect(state.iteration).toBe(0);
    expect(state.agents).toHaveLength(BEE_COLONY_DEFAULTS.foodSources);
    expect(state.evaluations).toBe(BEE_COLONY_DEFAULTS.foodSources);
    expect(state.optimizer).toBe("bee-colony");
    expect(state.simplex).toBeNull();
  });

  it("starts every source fresh", () => {
    for (const agent of build().state.agents) {
      expect(agent.exhaustion).toBe(0);
    }
  });

  it("refuses a colony too small to mix two sources", () => {
    expect(() => build(SPHERE, { foodSources: 1 })).toThrow(/at least two food sources/);
    expect(() => build(SPHERE, { limit: 0 })).toThrow(/Limit must be at least 1/);
  });
});

describe("determinism", () => {
  it("replays an identical run from the same seed", () => {
    expect(JSON.stringify(run(build(), 80))).toBe(JSON.stringify(run(build(), 80)));
  });

  it("uses no unseeded randomness", () => {
    const original = Math.random;
    Math.random = () => {
      throw new Error("core called Math.random");
    };
    try {
      expect(() => run(build(), 60)).not.toThrow();
    } finally {
      Math.random = original;
    }
  });
});

describe("the evaluation counter", () => {
  it("charges one per employed bee, one per onlooker, and one more for a scout", () => {
    // A cycle costs 2n, plus 1 on the cycles where a source is abandoned. Pinned exactly,
    // because the whole comparison between algorithms is denominated in evaluations.
    const n = 9;
    const optimizer = build(RASTRIGIN, { foodSources: n, maxIterations: 400 });

    let previous = optimizer.state.evaluations;
    const wrong: string[] = [];

    for (let i = 0; i < 200 && !optimizer.state.done; i += 1) {
      const state = optimizer.step();
      const spent = state.evaluations - previous;
      previous = state.evaluations;

      const expected = state.phase.id === "bee-scout" ? 2 * n + 1 : 2 * n;
      if (spent !== expected) {
        wrong.push(`cycle ${state.iteration}: ${state.phase.id} spent ${spent}, expected ${expected}`);
      }
    }

    expect(wrong).toEqual([]);
  });

  it("spends nothing after the run has finished", () => {
    const optimizer = build(SPHERE, { maxIterations: 3 });
    while (!optimizer.state.done) {
      optimizer.step();
    }
    const finished = optimizer.state;
    expect(optimizer.step()).toBe(finished);
    expect(optimizer.state.evaluations).toBe(finished.evaluations);
  });
});

describe("monotonicity and bounds", () => {
  it("never lets the best value get worse", () => {
    const regressions: string[] = [];
    for (const fn of [SPHERE, ROSENBROCK, RASTRIGIN, ACKLEY, EASOM]) {
      const states = run(build(fn, { maxIterations: 300 }), 200);
      for (let i = 1; i < states.length; i += 1) {
        const before = states[i - 1];
        const after = states[i];
        if (before && after && after.best.value > before.best.value) {
          regressions.push(`${fn.name} cycle ${after.iteration}`);
        }
      }
    }
    expect(regressions).toEqual([]);
  });

  it("keeps every source inside the domain, including the ones scouts drop in", () => {
    const escapes: string[] = [];
    for (const fn of [RASTRIGIN, ROSENBROCK, EASOM]) {
      const outside = (v: number) => v < fn.domain.min || v > fn.domain.max;
      for (const state of run(build(fn, { maxIterations: 300 }), 200)) {
        for (const agent of [...state.agents, state.best]) {
          if (outside(agent.x) || outside(agent.y)) {
            escapes.push(`${fn.name} cycle ${state.iteration}: (${agent.x}, ${agent.y})`);
          }
        }
      }
    }
    expect(escapes).toEqual([]);
  });

  it("reports exhaustion inside [0, 1]", () => {
    const bad: string[] = [];
    for (const state of run(build(RASTRIGIN, { maxIterations: 300 }), 200)) {
      for (const agent of state.agents) {
        if (agent.exhaustion === undefined || agent.exhaustion < 0 || agent.exhaustion > 1) {
          bad.push(`cycle ${state.iteration}: ${agent.exhaustion}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });
});

describe("the scout mechanism", () => {
  it("abandons a source that has resisted `limit` attempts", () => {
    const optimizer = build(RASTRIGIN, { limit: 6, maxIterations: 400 });
    let scouts = 0;
    for (let i = 0; i < 200 && !optimizer.state.done; i += 1) {
      if (optimizer.step().phase.id === "bee-scout") {
        scouts += 1;
      }
    }
    expect(scouts).toBeGreaterThan(3);
  });

  it("abandons at most one source per cycle, letting the others queue up", () => {
    // Restarting every expired source at once would relocate half the colony in a single frame.
    //
    // The evidence is that expired sources *pile up*: with a short fuse and a big colony, several
    // sit at full exhaustion at the same time, waiting their turn. If the scout phase cleared
    // every expired source, no more than one could ever be at full exhaustion at once.
    //
    // (An earlier version of this test tried to spot scouts by looking for long jumps. That does
    // not work: ordinary foraging mixes a source with a partner anywhere in the domain, so a
    // perfectly normal move can cross the whole map. The evaluation-count test above is what
    // pins the "at most one" arithmetic — 2n per cycle, 2n+1 when a scout fires.)
    const optimizer = build(RASTRIGIN, { limit: 2, foodSources: 12, maxIterations: 400 });
    let mostAtOnce = 0;

    for (let i = 0; i < 150 && !optimizer.state.done; i += 1) {
      const expired = optimizer.step().agents.filter((agent) => agent.exhaustion === 1).length;
      mostAtOnce = Math.max(mostAtOnce, expired);
    }

    expect(mostAtOnce).toBeGreaterThan(1);
  });

  it("never stalls the way the Bat Algorithm does", () => {
    // The reason this algorithm is in the app. Measured the same way the swarm was measured in
    // task 4: mean movement per agent per iteration over the last third of a long run, as a
    // percentage of the domain. The swarm settles at 0.01-0.03%; scouts keep the colony above it
    // by an order of magnitude, because an abandoned source relocates across the whole domain.
    const fn = RASTRIGIN;
    const span = fn.domain.max - fn.domain.min;
    const iterations = 300;

    const lateMotion = (make: () => Optimizer): number => {
      const optimizer = make();
      let previous = optimizer.state.agents.map((a) => ({ x: a.x, y: a.y }));
      let total = 0;
      let samples = 0;

      for (let i = 1; i <= iterations && !optimizer.state.done; i += 1) {
        const current = optimizer.step().agents.map((a) => ({ x: a.x, y: a.y }));
        if (i > iterations * 0.66) {
          let moved = 0;
          for (let k = 0; k < current.length; k += 1) {
            const now = current[k];
            const before = previous[k];
            if (now && before) moved += Math.hypot(now.x - before.x, now.y - before.y);
          }
          total += moved / current.length;
          samples += 1;
        }
        previous = current;
      }

      // A run that succeeded early never reaches the window and would report a motionless zero,
      // which is the opposite of what happened. Both runs below put the tolerance out of reach so
      // they have to spend the whole budget; this guards against that being undone.
      expect(samples).toBeGreaterThan(0);
      return (total / samples / span) * 100;
    };

    const colony = lateMotion(() =>
      createBeeColonyOptimizer(
        createObjective(fn),
        { ...BEE_COLONY_DEFAULTS, maxIterations: iterations + 1, tolerance: -1 },
        createRng(7),
      ),
    );
    const swarm = lateMotion(() =>
      createBatOptimizer(
        createObjective(fn),
        { ...BAT_DEFAULTS, maxIterations: iterations + 1, tolerance: -1 },
        createRng(7),
      ),
    );

    expect(swarm).toBeLessThan(0.1);
    expect(colony).toBeGreaterThan(swarm * 5);
  });
});

describe("convergence", () => {
  it("solves Sphere well inside its budget", () => {
    const optimizer = build(SPHERE, { maxIterations: 400 });
    run(optimizer, 400);
    expect(optimizer.state.best.value).toBeLessThan(1e-5);
  });

  it("finds a Himmelblau minimum", () => {
    const optimizer = build(HIMMELBLAU, { maxIterations: 400 });
    run(optimizer, 400);
    expect(optimizer.state.best.value).toBeLessThan(1e-4);
  });

  it("handles a terrain whose minimum is negative", () => {
    const optimizer = build(EASOM, { maxIterations: 400 });
    run(optimizer, 400);
    expect(optimizer.state.best.value).toBeLessThan(-0.9);
  });

  it("stops on tolerance rather than burning the whole budget", () => {
    const optimizer = build(SPHERE, { maxIterations: 5000, tolerance: 1e-4 });
    for (let i = 0; i < 5000 && !optimizer.state.done; i += 1) {
      optimizer.step();
    }
    expect(optimizer.state.reason).toBe("tolerance");
    expect(optimizer.state.iteration).toBeLessThan(5000);
  });
});

describe("the narrator's vocabulary", () => {
  it("names the initial state before any cycle has run", () => {
    expect(build().state.phase.id).toBe("bee-init");
  });

  it("reports each cycle with its own numbers", () => {
    const state = build(RASTRIGIN).step();
    expect(state.phase.id).toBe("bee-cycle");
    expect(state.phase.detail).toMatch(
      new RegExp(`of ${BEE_COLONY_DEFAULTS.foodSources} employed bees`),
    );
  });
});
