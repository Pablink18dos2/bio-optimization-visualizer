import { describe, expect, it } from "vitest";

import { BAT_DEFAULTS, createBatOptimizer } from "../../src/core/bat";
import type { BatParams } from "../../src/core/bat";
import { RASTRIGIN, ROSENBROCK, SPHERE } from "../../src/core/functions";
import type { BenchmarkFunction } from "../../src/core/functions";
import { createObjective } from "../../src/core/objective";
import { createRng } from "../../src/core/rng";
import type { Optimizer, OptimizerState } from "../../src/core/types";

const SEED = 42;

const build = (
  fn: BenchmarkFunction = SPHERE,
  overrides: Partial<BatParams> = {},
  seed = SEED,
): Optimizer => {
  const params: BatParams = { ...BAT_DEFAULTS, ...overrides };
  return createBatOptimizer(createObjective(fn), params, createRng(seed));
};

const run = (optimizer: Optimizer, steps: number): OptimizerState[] => {
  const states: OptimizerState[] = [optimizer.state];
  for (let i = 0; i < steps; i += 1) {
    states.push(optimizer.step());
  }
  return states;
};

describe("the initial state", () => {
  it("starts at iteration 0 with the swarm already placed and evaluated", () => {
    const state = build().state;
    expect(state.iteration).toBe(0);
    expect(state.agents).toHaveLength(BAT_DEFAULTS.populationSize);
    expect(state.evaluations).toBe(BAT_DEFAULTS.populationSize);
    expect(state.optimizer).toBe("bat");
  });

  it("has no simplex — that belongs to Nelder-Mead", () => {
    expect(build().state.simplex).toBeNull();
  });

  it("starts the swarm at rest", () => {
    for (const agent of build().state.agents) {
      expect(agent.vx).toBe(0);
      expect(agent.vy).toBe(0);
    }
  });

  it("reports the best of the initial swarm, not a placeholder", () => {
    const state = build().state;
    const lowest = Math.min(...state.agents.map((agent) => agent.value));
    expect(state.best.value).toBe(lowest);
  });

  it("refuses a swarm with no bats in it", () => {
    expect(() => build(SPHERE, { populationSize: 0 })).toThrow(/at least one bat/);
  });
});

describe("determinism", () => {
  it("replays an identical run from the same seed", () => {
    const a = run(build(RASTRIGIN), 60);
    const b = run(build(RASTRIGIN), 60);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });

  it("takes a different path from a different seed", () => {
    const a = run(build(RASTRIGIN, {}, 1), 60);
    const b = run(build(RASTRIGIN, {}, 2), 60);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
  });

  it("uses no unseeded randomness at all", () => {
    // If Math.random ever creeps into core, this is what catches it.
    const original = Math.random;
    Math.random = () => {
      throw new Error("core called Math.random");
    };
    try {
      expect(() => run(build(RASTRIGIN), 40)).not.toThrow();
    } finally {
      Math.random = original;
    }
  });
});

describe("the evaluation counter", () => {
  it("spends exactly one evaluation per bat per iteration", () => {
    // The arithmetic has to be doable on paper: the population once to place it, then the
    // population again for every iteration. If this drifts, every comparison the app makes is
    // wrong, so it is pinned exactly rather than approximately.
    const size = 7;
    const optimizer = build(RASTRIGIN, { populationSize: size, maxIterations: 1000 });

    for (let iteration = 1; iteration <= 30; iteration += 1) {
      const state = optimizer.step();
      expect(state.evaluations).toBe(size * (iteration + 1));
    }
  });

  it("never spends an evaluation after the run has finished", () => {
    const optimizer = build(SPHERE, { maxIterations: 3 });
    while (!optimizer.state.done) {
      optimizer.step();
    }

    const finished = optimizer.state;
    expect(optimizer.step()).toBe(finished);
    expect(optimizer.state.evaluations).toBe(finished.evaluations);
  });
});

describe("monotonicity", () => {
  it("never lets the best value get worse", () => {
    for (const fn of [SPHERE, ROSENBROCK, RASTRIGIN]) {
      const states = run(build(fn, { maxIterations: 400 }), 200);
      for (let i = 1; i < states.length; i += 1) {
        const previous = states[i - 1];
        const current = states[i];
        expect(previous).toBeDefined();
        expect(current).toBeDefined();
        if (previous && current) {
          expect(current.best.value).toBeLessThanOrEqual(previous.best.value);
        }
      }
    }
  });

  it("keeps the reported best consistent with the swarm it describes", () => {
    for (const state of run(build(RASTRIGIN), 80)) {
      const lowest = Math.min(...state.agents.map((agent) => agent.value));
      expect(state.best.value).toBeLessThanOrEqual(lowest);
    }
  });
});

describe("bounds", () => {
  it("keeps every bat inside the domain on every function", () => {
    for (const fn of [SPHERE, ROSENBROCK, RASTRIGIN]) {
      for (const state of run(build(fn, { maxIterations: 400 }), 150)) {
        for (const agent of state.agents) {
          expect(agent.x).toBeGreaterThanOrEqual(fn.domain.min);
          expect(agent.x).toBeLessThanOrEqual(fn.domain.max);
          expect(agent.y).toBeGreaterThanOrEqual(fn.domain.min);
          expect(agent.y).toBeLessThanOrEqual(fn.domain.max);
        }
        expect(state.best.x).toBeGreaterThanOrEqual(fn.domain.min);
        expect(state.best.x).toBeLessThanOrEqual(fn.domain.max);
      }
    }
  });

  it("holds velocity under its ceiling", () => {
    const fn = RASTRIGIN;
    const limit = BAT_DEFAULTS.velocityLimit * (fn.domain.max - fn.domain.min);
    for (const state of run(build(fn, { maxIterations: 400 }), 150)) {
      for (const agent of state.agents) {
        expect(Math.abs(agent.vx)).toBeLessThanOrEqual(limit);
        expect(Math.abs(agent.vy)).toBeLessThanOrEqual(limit);
      }
    }
  });
});

describe("convergence", () => {
  it("solves Sphere well inside its iteration budget", () => {
    const optimizer = build(SPHERE);
    run(optimizer, BAT_DEFAULTS.maxIterations);
    expect(optimizer.state.best.value).toBeLessThan(1e-3);
  });

  it("gets into Rosenbrock's valley", () => {
    // Following the valley floor is the part global search is bad at, so the bar is the valley
    // itself, not the minimum at the end of it.
    const optimizer = build(ROSENBROCK, { maxIterations: 400 });
    run(optimizer, 400);
    expect(optimizer.state.best.value).toBeLessThan(0.5);
  });

  it("stops on tolerance rather than burning the whole budget on Sphere", () => {
    const optimizer = build(SPHERE, { maxIterations: 5000, tolerance: 1e-4 });
    for (let i = 0; i < 5000 && !optimizer.state.done; i += 1) {
      optimizer.step();
    }
    expect(optimizer.state.reason).toBe("tolerance");
    expect(optimizer.state.iteration).toBeLessThan(5000);
    expect(optimizer.state.best.value).toBeLessThanOrEqual(1e-4);
  });

  it("stops on the iteration budget when it cannot reach the tolerance", () => {
    const optimizer = build(RASTRIGIN, { maxIterations: 12, tolerance: 1e-12 });
    run(optimizer, 12);
    expect(optimizer.state.done).toBe(true);
    expect(optimizer.state.reason).toBe("max-iterations");
    expect(optimizer.state.iteration).toBe(12);
  });

  it("works with a single bat, which has nobody to fly relative to", () => {
    const optimizer = build(SPHERE, { populationSize: 1, maxIterations: 300 });
    run(optimizer, 300);
    expect(Number.isFinite(optimizer.state.best.value)).toBe(true);
  });
});

describe("the narrator's vocabulary", () => {
  it("names the initial state before any iteration has run", () => {
    expect(build().state.phase.id).toBe("bat-init");
  });

  it("reports the first sweep with this iteration's own numbers", () => {
    // A scattered swarm always has bats that improve by moving toward the best, so the first
    // iteration is a sweep rather than a stall.
    const optimizer = build(RASTRIGIN);
    const state = optimizer.step();

    expect(state.phase.id).toBe("bat-sweep");
    expect(state.phase.label.length).toBeGreaterThan(0);
    // A detail that does not mention the population is a generic description, not a report.
    expect(state.phase.detail).toMatch(new RegExp(`of ${BAT_DEFAULTS.populationSize} bats`));
  });

  it("says so when the roost has collapsed and stopped improving", () => {
    // The stall is the honest late-run behaviour of the Bat Algorithm and the reason the hybrid
    // exists, so it gets a phase of its own instead of being reported as a sweep with a zero in it.
    const optimizer = build(RASTRIGIN, { maxIterations: 400 });
    const stalls = [];
    for (let i = 0; i < 300; i += 1) {
      const state = optimizer.step();
      if (state.phase.id === "bat-stall") {
        stalls.push(state.phase.detail);
      }
    }

    expect(stalls.length).toBeGreaterThan(50);
    expect(stalls[0]).toMatch(/collapsed to within/);
  });
});
