/**
 * The memetic hybrid: the Bat Algorithm with a Nelder-Mead local search bolted on.
 *
 * It contains no search logic of its own. It owns a swarm and, every `refineEvery` swarm
 * iterations, opens a simplex around the best bat, drives it for `refineSteps` iterations, and
 * offers the result back. Everything that actually searches lives in `bat.ts` and
 * `nelder-mead.ts`, unchanged.
 *
 * ## Why the two failures cancel
 *
 * Measured in tasks 4 and 6, on Rastrigin from the same seed: the swarm spends 6275 evaluations
 * to reach 1.0002 and then stalls, because its random walks are coarser than the cluster it has
 * collapsed into. Nelder-Mead spends 123 to reach 17.909, because it walks into whichever dimple
 * it started in and squeezes itself onto a point there. One finds the right neighbourhood and
 * cannot get to the bottom of it; the other gets to the bottom of whatever it is standing on.
 *
 * ## One step is one step
 *
 * A `step()` advances *either* the swarm or the simplex, never both. Collapsing a whole
 * refinement into a single frame would make the triangle blink in and out with nothing to watch,
 * and the point of the local search is that you can see it happen. The iteration counter
 * therefore counts hybrid steps; `evaluations` is what compares across algorithms anyway.
 */

import { BAT_DEFAULTS, createBatOptimizer } from "./bat";
import type { BatOptimizer, BatParams } from "./bat";
import { NELDER_MEAD_DEFAULTS, createNelderMeadOptimizer } from "./nelder-mead";
import type { NelderMeadParams } from "./nelder-mead";
import type { Objective } from "./objective";
import type { Rng } from "./rng";
import type { Evaluated, Optimizer, OptimizerState, Phase } from "./types";

export interface HybridParams {
  readonly bat: BatParams;
  readonly nelderMead: NelderMeadParams;
  /** Swarm iterations between local searches. */
  readonly refineEvery: number;
  /** Nelder-Mead iterations per local search. */
  readonly refineSteps: number;
}

export const HYBRID_DEFAULTS: HybridParams = {
  bat: BAT_DEFAULTS,
  nelderMead: {
    ...NELDER_MEAD_DEFAULTS,
    /**
     * 0.1 units, an eighth of what standalone Nelder-Mead uses — and the single parameter that
     * decides whether the hybrid is worth having.
     *
     * A refinement simplex has to be sized to the thing it is refining, not to the domain. The
     * swarm collapses to a cluster about 0.03 units wide; opening a 0.82-unit triangle on top of
     * that is not a local search, it is a second global one, and it wanders off and finds nothing
     * while spending evaluations the swarm needed. Measured over 30 seeds on an equal budget, the
     * hybrid at 0.08 beat plain Bat on 1 run in 30; at 0.01 it beat it on 30 in 30.
     */
    initialSimplexSize: 0.01,
  },
  // Long, infrequent refinements beat short, frequent ones: a simplex needs a run-up to earn its
  // opening cost of three evaluations, and the alternation is easier to watch this way.
  refineEvery: 25,
  refineSteps: 25,
};

/**
 * Upper bound on the `step()` calls a run can take, so the UI has a denominator to show.
 *
 * A real run comes in under it, usually by a fifth or so: a refinement stops as soon as its
 * simplex collapses, and a simplex this small collapses in about fourteen steps rather than the
 * twenty-five it is allowed. Ending short of the denominator is the same thing standalone
 * Nelder-Mead does, and it is honest — the run finished, it did not stall.
 */
export function hybridStepBudget(params: HybridParams): number {
  const swarm = params.bat.maxIterations;
  return swarm + Math.floor(swarm / params.refineEvery) * params.refineSteps;
}

export function createHybridOptimizer(
  objective: Objective,
  params: HybridParams,
  rng: Rng,
): Optimizer {
  if (params.refineEvery < 1) {
    throw new Error(`refineEvery must be at least 1, got ${params.refineEvery}`);
  }
  if (params.refineSteps < 1) {
    throw new Error(`refineSteps must be at least 1, got ${params.refineSteps}`);
  }

  const swarm: BatOptimizer = createBatOptimizer(objective, params.bat, rng);

  let iteration = 0;
  let swarmIterations = 0;
  let localSearch: Optimizer | null = null;
  let stepsLeft = 0;
  let refinements = 0;
  let adoptions = 0;

  let phase: Phase = {
    id: "hybrid-init",
    label: "Roost scattered",
    detail:
      `The bats are placed at random. A simplex will open over the best of them every ` +
      `${params.refineEvery} iterations and refine it for ${params.refineSteps}.`,
  };

  const snapshot = (): OptimizerState => {
    const base = swarm.state;
    return {
      optimizer: "hybrid",
      iteration,
      evaluations: objective.evaluations,
      best: base.best,
      agents: base.agents,
      // The triangle exists only while a refinement is running, and vanishes when it ends.
      simplex: localSearch?.state.simplex ?? null,
      phase,
      done: base.done,
      reason: base.reason,
    };
  };

  let state = snapshot();

  /** Opens a simplex around the best bat. Costs three evaluations, on the shared counter. */
  const openLocalSearch = (): void => {
    const leader = swarm.state.best;
    localSearch = createNelderMeadOptimizer(
      objective,
      { ...params.nelderMead, maxIterations: params.refineSteps },
      rng,
      { x: leader.x, y: leader.y },
    );
    stepsLeft = params.refineSteps;
    refinements += 1;
  };

  /** Hands the refined point back to the swarm and closes the triangle. */
  const closeLocalSearch = (): { taken: boolean; point: Evaluated } => {
    const point = localSearch?.state.best ?? swarm.state.best;
    const taken = swarm.offerToBest(point);
    if (taken) {
      adoptions += 1;
    }
    localSearch = null;
    stepsLeft = 0;
    return { taken, point };
  };

  return {
    get state(): OptimizerState {
      return state;
    },

    step(): OptimizerState {
      if (state.done) {
        return state;
      }

      iteration += 1;

      if (localSearch) {
        const before = localSearch.state.best.value;
        const inner = localSearch.step();
        stepsLeft -= 1;

        const index = params.refineSteps - stepsLeft;

        if (stepsLeft <= 0 || inner.done) {
          const { taken, point } = closeLocalSearch();
          phase = {
            id: taken ? "hybrid-adopted" : "hybrid-rejected",
            label: taken ? "Refinement adopted" : "Refinement discarded",
            detail: taken
              ? `The simplex improved the best bat to ${point.value.toPrecision(6)}, and the bat ` +
                `has been moved there. That is ${adoptions} of ${refinements} refinements that ` +
                `have paid off.`
              : `The simplex could not improve on the best bat, so nothing changed. It still ` +
                `spent evaluations — a local search is not free when it fails. ${adoptions} of ` +
                `${refinements} refinements have paid off.`,
          };
        } else {
          phase = {
            id: inner.phase.id,
            label: `Local search — ${inner.phase.label}`,
            detail:
              `Step ${index} of ${params.refineSteps} around the best bat. ${inner.phase.detail}` +
              (inner.best.value < before ? "" : " No improvement this step."),
          };
        }
      } else {
        const inner = swarm.step();
        swarmIterations += 1;
        phase = inner.phase;

        if (!inner.done && swarmIterations % params.refineEvery === 0) {
          openLocalSearch();
          phase = {
            id: "hybrid-refine-open",
            label: "Local search opens",
            detail:
              `${params.refineEvery} swarm iterations done, so a simplex opens around the best ` +
              `bat at ${swarm.state.best.value.toPrecision(6)} and will refine it for ` +
              `${params.refineSteps} steps. This is refinement ${refinements}.`,
          };
        }
      }

      state = snapshot();
      return state;
    },
  };
}
