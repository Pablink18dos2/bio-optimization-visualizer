/**
 * The benchmark function catalogue.
 *
 * Eleven terrains, ordered roughly easiest to hardest, each chosen because it defeats a
 * different naive strategy. Together they are the argument the app is making: a pure local
 * search solves the gentle ones and walks straight into a trap on the rest, a pure global search
 * finds the right basin but crawls to the bottom of it, and the hybrid does both.
 *
 * **Not all of them bottom out at zero.** Easom's minimum is -1, Cross-in-tray's is -2.06, and
 * Schwefel's is 2.55e-5 rather than the 0 the literature usually quotes — that 0 is an artefact
 * of rounding its 418.9829 constant, and taking it at face value would mean the tolerance check
 * never fires and the reported gap to the optimum is wrong. Every optimum below was located
 * numerically rather than copied.
 *
 * Nothing depends on the minimum being zero: the colour scale, the convergence chart and the
 * stopping rule all work from `optimalValue`.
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

export type BenchmarkId =
  | "sphere"
  | "camel"
  | "beale"
  | "rosenbrock"
  | "himmelblau"
  | "cross-in-tray"
  | "griewank"
  | "rastrigin"
  | "ackley"
  | "easom"
  | "schwefel";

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

export const CAMEL: BenchmarkFunction = {
  id: "camel",
  name: "Three-hump camel",
  description:
    "A gentle bowl with two shallow side humps. Easy enough that a local search almost always wins, which is worth seeing before the ones where it does not.",
  domain: { min: -5, max: 5 },
  optima: [{ x: 0, y: 0 }],
  optimalValue: 0,
  evaluate: (x, y) => {
    const x2 = x * x;
    return 2 * x2 - 1.05 * x2 * x2 + (x2 * x2 * x2) / 6 + x * y + y * y;
  },
};

export const BEALE: BenchmarkFunction = {
  id: "beale",
  name: "Beale",
  description:
    "Sharp curved valleys running to the corners, with the minimum off-centre. Punishes anything that assumes the landscape is symmetric about the origin.",
  domain: { min: -4.5, max: 4.5 },
  optima: [{ x: 3, y: 0.5 }],
  optimalValue: 0,
  evaluate: (x, y) => {
    const a = 1.5 - x + x * y;
    const b = 2.25 - x + x * y * y;
    const c = 2.625 - x + x * y * y * y;
    return a * a + b * b + c * c;
  },
};

export const CROSS_IN_TRAY: BenchmarkFunction = {
  id: "cross-in-tray",
  name: "Cross-in-tray",
  description:
    "Four deep wells at the ends of a cross, separated by sharp ridges. Like Himmelblau but with nothing smooth to slide down between the answers.",
  domain: { min: -10, max: 10 },
  optima: [
    { x: 1.349406625, y: 1.349406625 },
    { x: -1.349406625, y: 1.349406625 },
    { x: 1.349406625, y: -1.349406625 },
    { x: -1.349406625, y: -1.349406625 },
  ],
  optimalValue: -2.06261187082,
  evaluate: (x, y) => {
    const inner = Math.abs(
      Math.sin(x) * Math.sin(y) * Math.exp(Math.abs(100 - Math.sqrt(x * x + y * y) / Math.PI)),
    );
    return -0.0001 * Math.pow(inner + 1, 0.1);
  },
};

export const GRIEWANK: BenchmarkFunction = {
  id: "griewank",
  name: "Griewank",
  description:
    "A wide smooth bowl with a fine ripple laid over it. Zoomed out it looks solvable; up close every step is uphill in some direction.",
  domain: { min: -60, max: 60 },
  optima: [{ x: 0, y: 0 }],
  optimalValue: 0,
  evaluate: (x, y) =>
    1 + (x * x + y * y) / 4000 - Math.cos(x) * Math.cos(y / Math.SQRT2),
};

export const EASOM: BenchmarkFunction = {
  id: "easom",
  name: "Easom",
  description:
    "A needle in a flat plain. The whole domain is worth about the same except for one narrow spike, so there is no gradient anywhere to lead you to it.",
  domain: { min: -8, max: 8 },
  optima: [{ x: Math.PI, y: Math.PI }],
  optimalValue: -1,
  evaluate: (x, y) =>
    -Math.cos(x) * Math.cos(y) * Math.exp(-((x - Math.PI) ** 2 + (y - Math.PI) ** 2)),
};

export const SCHWEFEL: BenchmarkFunction = {
  id: "schwefel",
  name: "Schwefel",
  description:
    "Deceptive: the global minimum hides near a corner, far from the second-best basin the search naturally falls into. Rewards exactly the wrong instinct.",
  domain: { min: -500, max: 500 },
  optima: [{ x: 420.9687462, y: 420.9687462 }],
  // Not zero. The usual "0" comes from rounding the 418.9829 constant; this is the value the
  // function actually reaches at its minimiser.
  optimalValue: 2.54551323451e-5,
  evaluate: (x, y) =>
    418.9829 * 2 -
    (x * Math.sin(Math.sqrt(Math.abs(x))) + y * Math.sin(Math.sqrt(Math.abs(y)))),
};

/** Ordered easiest to hardest — this is the order the terrain selector shows. */
export const BENCHMARKS: readonly BenchmarkFunction[] = [
  SPHERE,
  CAMEL,
  BEALE,
  ROSENBROCK,
  HIMMELBLAU,
  CROSS_IN_TRAY,
  GRIEWANK,
  RASTRIGIN,
  ACKLEY,
  EASOM,
  SCHWEFEL,
];

const BY_ID = new Map<BenchmarkId, BenchmarkFunction>(BENCHMARKS.map((fn) => [fn.id, fn]));

export function getBenchmark(id: BenchmarkId): BenchmarkFunction {
  const fn = BY_ID.get(id);
  if (!fn) {
    throw new Error(`Unknown benchmark function: ${id}`);
  }
  return fn;
}
