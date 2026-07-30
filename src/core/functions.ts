/**
 * The benchmark function catalogue.
 *
 * Five classics, each chosen because it defeats a different naive strategy. Together they are
 * the argument the app is making: a pure local search solves the first two and fails the next
 * two, a pure global search finds the right basin but crawls to the bottom of it, and the
 * hybrid does both.
 *
 * All five have a global minimum of exactly 0, which keeps the convergence chart comparable
 * across functions and makes a log scale meaningful.
 *
 * Everything here is pure: no DOM, no canvas, no timers, no `Math.random`.
 */

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

/** A square search space: both coordinates run from `min` to `max`. */
export interface Domain {
  readonly min: number;
  readonly max: number;
}

export type BenchmarkId = "sphere" | "rosenbrock" | "rastrigin" | "ackley" | "himmelblau";

export interface BenchmarkFunction {
  readonly id: BenchmarkId;
  readonly name: string;
  /** One line on what this function does to an optimizer that gets it wrong. */
  readonly description: string;
  readonly domain: Domain;
  /** Every global minimiser. Four of the five have one; Himmelblau has four. */
  readonly optima: readonly Vec2[];
  /** The value at every one of those optima. Zero for all five. */
  readonly optimalValue: number;
  evaluate(x: number, y: number): number;
}

const TWO_PI = 2 * Math.PI;

export const SPHERE: BenchmarkFunction = {
  id: "sphere",
  name: "Sphere",
  description:
    "Convex and unimodal — one smooth bowl with the minimum at the bottom. The sanity check: anything that fails here is broken.",
  domain: { min: -5.12, max: 5.12 },
  optima: [{ x: 0, y: 0 }],
  optimalValue: 0,
  evaluate: (x, y) => x * x + y * y,
};

export const ROSENBROCK: BenchmarkFunction = {
  id: "rosenbrock",
  name: "Rosenbrock",
  description:
    "A long curved valley, nearly flat along its floor. Finding the valley is easy; following it to the minimum is where optimizers stall.",
  domain: { min: -2.048, max: 2.048 },
  optima: [{ x: 1, y: 1 }],
  optimalValue: 0,
  evaluate: (x, y) => {
    const a = 1 - x;
    const b = y - x * x;
    return a * a + 100 * b * b;
  },
};

export const RASTRIGIN: BenchmarkFunction = {
  id: "rastrigin",
  name: "Rastrigin",
  description:
    "A regular lattice of local minima laid over a bowl. Punishes pure local search, which settles into whichever dimple it started nearest.",
  domain: { min: -5.12, max: 5.12 },
  optima: [{ x: 0, y: 0 }],
  optimalValue: 0,
  evaluate: (x, y) =>
    20 + (x * x - 10 * Math.cos(TWO_PI * x)) + (y * y - 10 * Math.cos(TWO_PI * y)),
};

export const ACKLEY: BenchmarkFunction = {
  id: "ackley",
  name: "Ackley",
  description:
    "Rings of local minima over a gently sloping bowl, with a narrow hole at the centre. Stepping away from the optimum can improve your value — that is the trap.",
  domain: { min: -5, max: 5 },
  optima: [{ x: 0, y: 0 }],
  optimalValue: 0,
  evaluate: (x, y) => {
    const meanSquare = 0.5 * (x * x + y * y);
    const meanCos = 0.5 * (Math.cos(TWO_PI * x) + Math.cos(TWO_PI * y));
    return -20 * Math.exp(-0.2 * Math.sqrt(meanSquare)) - Math.exp(meanCos) + 20 + Math.E;
  },
};

export const HIMMELBLAU: BenchmarkFunction = {
  id: "himmelblau",
  name: "Himmelblau",
  description:
    "Four global minima of equal depth. Shows whether a swarm explores all four or collapses onto whichever one it found first.",
  domain: { min: -5, max: 5 },
  optima: [
    { x: 3, y: 2 },
    { x: -2.805118, y: 3.131312 },
    { x: -3.77931, y: -3.283186 },
    { x: 3.584428, y: -1.848126 },
  ],
  optimalValue: 0,
  evaluate: (x, y) => {
    const a = x * x + y - 11;
    const b = x + y * y - 7;
    return a * a + b * b;
  },
};

/** Ordered easiest to hardest — this is the order the function selector shows. */
export const BENCHMARKS: readonly BenchmarkFunction[] = [
  SPHERE,
  ROSENBROCK,
  RASTRIGIN,
  ACKLEY,
  HIMMELBLAU,
];

const BY_ID = new Map<BenchmarkId, BenchmarkFunction>(BENCHMARKS.map((fn) => [fn.id, fn]));

export function getBenchmark(id: BenchmarkId): BenchmarkFunction {
  const fn = BY_ID.get(id);
  if (!fn) {
    throw new Error(`Unknown benchmark function: ${id}`);
  }
  return fn;
}
