/**
 * The algorithm registry the selector reads from.
 *
 * Each entry knows how to start a run and how long that run is allowed to be. Task 7 adds the
 * hybrid here; task 8 turns the parameters below into an editable panel, at which point
 * `maxIterations` stops being a constant read off the defaults.
 */

import { BAT_DEFAULTS, createBatOptimizer } from "../core/bat";
import { HYBRID_DEFAULTS, createHybridOptimizer, hybridStepBudget } from "../core/hybrid";
import { NELDER_MEAD_DEFAULTS, createNelderMeadOptimizer } from "../core/nelder-mead";
import type { Objective } from "../core/objective";
import type { Rng } from "../core/rng";
import type { Optimizer, OptimizerId } from "../core/types";

export interface AlgorithmOption {
  readonly id: OptimizerId;
  readonly name: string;
  /** One line for the subtitle: what this one is good at and what it is not. */
  readonly summary: string;
  readonly maxIterations: number;
  create(objective: Objective, rng: Rng): Optimizer;
}

export const ALGORITHMS: readonly AlgorithmOption[] = [
  {
    id: "bat",
    name: "Bat Algorithm",
    summary:
      "A swarm that echolocates its way toward the best bat it has found. Finds the right region, then stalls in it.",
    maxIterations: BAT_DEFAULTS.maxIterations,
    create: (objective, rng) => createBatOptimizer(objective, BAT_DEFAULTS, rng),
  },
  {
    id: "nelder-mead",
    name: "Nelder-Mead",
    summary:
      "A triangle that reflects, stretches and squeezes downhill. Refines beautifully and explores not at all.",
    maxIterations: NELDER_MEAD_DEFAULTS.maxIterations,
    create: (objective, rng) => createNelderMeadOptimizer(objective, NELDER_MEAD_DEFAULTS, rng),
  },
  {
    id: "hybrid",
    name: "Hybrid (Bat + Nelder-Mead)",
    summary:
      "The swarm searches; every 25 iterations a simplex opens over the best bat and refines it. A few percent of the evaluations, spent where they count.",
    maxIterations: hybridStepBudget(HYBRID_DEFAULTS),
    create: (objective, rng) => createHybridOptimizer(objective, HYBRID_DEFAULTS, rng),
  },
];

export function getAlgorithm(id: OptimizerId): AlgorithmOption {
  const option = ALGORITHMS.find((entry) => entry.id === id);
  if (!option) {
    throw new Error(`Unknown algorithm: ${id}`);
  }
  return option;
}
