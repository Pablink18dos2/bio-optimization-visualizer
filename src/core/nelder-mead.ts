/**
 * The Nelder-Mead simplex method (1965) as a step generator.
 *
 * Not bio-inspired and not stochastic: a deterministic direct search that keeps n+1 points — a
 * triangle, in 2D — and moves the worst of them through the centroid of the others, stretching
 * when that goes well and shrinking when it does not. Randomness enters only through where the
 * first triangle is placed.
 *
 * It is here as the counterweight to the Bat Algorithm. It refines beautifully and explores not
 * at all: on Rastrigin it walks straight into whichever dimple it started nearest and collapses
 * there, which is the observation the hybrid is built on.
 *
 * One iteration is one pass of the standard algorithm — order, centroid, reflect, then expand or
 * contract or shrink — and it reports which of those it actually performed.
 */

import type { Objective } from "./objective";
import type { Rng } from "./rng";
import type { Evaluated, Optimizer, OptimizerState, Phase, TerminationReason } from "./types";

export interface NelderMeadParams {
  /**
   * Side of the starting triangle, as a fraction of the domain span.
   *
   * This one parameter decides whether the method is local at all. On Rastrigin, whose local
   * minima sit one unit apart, a triangle of 0.82 units settles into the dimple it started in,
   * while one of 1.02 units steps clean over the ridge and wanders — accidental exploration that
   * has nothing to do with the method and everything to do with the triangle outgrowing the
   * feature it is sitting on.
   */
  readonly initialSimplexSize: number;
  /** α — how far past the centroid the worst vertex is thrown. */
  readonly reflection: number;
  /** γ — how much further to go when a reflection beats the best vertex. */
  readonly expansion: number;
  /** ρ — how far back toward the centroid to pull when a reflection disappoints. */
  readonly contraction: number;
  /** σ — how far the whole triangle pulls toward its best vertex when nothing else worked. */
  readonly shrink: number;
  readonly maxIterations: number;
  readonly tolerance: number;
  /** Stop once the triangle is smaller than this fraction of the domain span. */
  readonly collapseTolerance: number;
}

export const NELDER_MEAD_DEFAULTS: NelderMeadParams = {
  // 0.82 units on Rastrigin — the largest triangle that is still visibly local, and 48px on a
  // 600px canvas, which is big enough to watch it work.
  initialSimplexSize: 0.08,
  reflection: 1,
  expansion: 2,
  contraction: 0.5,
  shrink: 0.5,
  maxIterations: 250,
  tolerance: 1e-6,
  collapseTolerance: 1e-9,
};

const INITIAL_PHASE: Phase = {
  id: "nm-init",
  label: "Simplex placed",
  detail: "Three points form the starting triangle. The worst of them moves first.",
};

function byValue(a: Evaluated, b: Evaluated): number {
  return a.value - b.value;
}

export function createNelderMeadOptimizer(
  objective: Objective,
  params: NelderMeadParams,
  rng: Rng,
  /** Where to put the first triangle. Random inside the domain when omitted. */
  start?: { readonly x: number; readonly y: number },
): Optimizer {
  if (params.expansion <= 1) {
    throw new Error(`Expansion must exceed 1, got ${params.expansion}`);
  }
  if (params.contraction <= 0 || params.contraction >= 1) {
    throw new Error(`Contraction must be between 0 and 1, got ${params.contraction}`);
  }

  const { min, max } = objective.fn.domain;
  const span = max - min;
  const side = params.initialSimplexSize * span;
  const target = objective.fn.optimalValue + params.tolerance;
  const collapseAt = params.collapseTolerance * span;

  const origin = start ?? { x: rng.between(min, max), y: rng.between(min, max) };

  // Offset away from whichever wall is closer, so a start near a corner still gets a triangle
  // with area rather than three clamped points on top of each other.
  const dx = origin.x + side <= max ? side : -side;
  const dy = origin.y + side <= max ? side : -side;

  let simplex: Evaluated[] = [
    objective.at(origin.x, origin.y),
    objective.at(origin.x + dx, origin.y),
    objective.at(origin.x, origin.y + dy),
  ].sort(byValue);

  let iteration = 0;
  let phase = INITIAL_PHASE;
  let reason: TerminationReason | null = null;

  const vertex = (index: number): Evaluated => {
    const point = simplex[index];
    if (!point) {
      throw new Error(`The simplex lost vertex ${index}`);
    }
    return point;
  };

  /** How far the triangle reaches from its best vertex. */
  const size = (): number => {
    const best = vertex(0);
    return Math.max(
      ...simplex.map((point) => Math.hypot(point.x - best.x, point.y - best.y)),
    );
  };

  /**
   * Last resort: nothing along the reflection axis helped, so pull the whole triangle in toward
   * the vertex that is working. The only move that costs two evaluations.
   */
  const shrinkSimplex = (): void => {
    const anchor = vertex(0);
    simplex = [
      anchor,
      ...simplex.slice(1).map((point) =>
        objective.at(
          anchor.x + params.shrink * (point.x - anchor.x),
          anchor.y + params.shrink * (point.y - anchor.y),
        ),
      ),
    ];
    phase = {
      id: "nm-shrink",
      label: "Shrink",
      detail:
        `Neither reflecting nor contracting improved anything, so the whole triangle pulled in ` +
        `toward its best vertex. It now reaches ${size().toPrecision(4)} units.`,
    };
  };

  const snapshot = (): OptimizerState => ({
    optimizer: "nelder-mead",
    iteration,
    evaluations: objective.evaluations,
    best: vertex(0),
    agents: [],
    simplex: [...simplex],
    phase,
    done: reason !== null,
    reason,
  });

  const checkTermination = (): void => {
    if (vertex(0).value <= target) {
      reason = "tolerance";
    } else if (size() < collapseAt) {
      reason = "simplex-collapsed";
    } else if (iteration >= params.maxIterations) {
      reason = "max-iterations";
    }
  };

  checkTermination();
  let state = snapshot();

  return {
    get state(): OptimizerState {
      return state;
    },

    step(): OptimizerState {
      if (reason !== null) {
        return state;
      }

      iteration += 1;

      const best = vertex(0);
      const second = vertex(1);
      const worst = vertex(2);

      // Centroid of everything except the worst vertex — in 2D, the midpoint of the other two.
      const cx = (best.x + second.x) / 2;
      const cy = (best.y + second.y) / 2;

      const reflected = objective.at(
        cx + params.reflection * (cx - worst.x),
        cy + params.reflection * (cy - worst.y),
      );

      if (reflected.value < best.value) {
        // The reflection beat everything, so the direction looks worth pushing further.
        const expanded = objective.at(
          cx + params.expansion * (reflected.x - cx),
          cy + params.expansion * (reflected.y - cy),
        );

        if (expanded.value < reflected.value) {
          simplex = [best, second, expanded];
          phase = {
            id: "nm-expansion",
            label: "Expansion",
            detail:
              `The reflection beat the best vertex, so the step was stretched further and paid ` +
              `off again: ${expanded.value.toPrecision(5)} against the reflection's ` +
              `${reflected.value.toPrecision(5)}.`,
          };
        } else {
          simplex = [best, second, reflected];
          phase = {
            id: "nm-reflection",
            label: "Reflection",
            detail:
              `The reflection beat the best vertex at ${reflected.value.toPrecision(5)}, but ` +
              `stretching it further did not, so the reflection is kept.`,
          };
        }
      } else if (reflected.value < second.value) {
        simplex = [best, second, reflected];
        phase = {
          id: "nm-reflection",
          label: "Reflection",
          detail:
            `The worst vertex was thrown through the centroid of the other two and landed at ` +
            `${reflected.value.toPrecision(5)} — better than the second vertex, so it is kept.`,
        };
      } else if (reflected.value < worst.value) {
        // Outside contraction: the reflection improved on the worst but not enough. Pull back
        // toward the centroid, staying on the reflection's side.
        const contracted = objective.at(
          cx + params.contraction * (reflected.x - cx),
          cy + params.contraction * (reflected.y - cy),
        );

        if (contracted.value <= reflected.value) {
          simplex = [best, second, contracted];
          phase = {
            id: "nm-contraction-outside",
            label: "Outside contraction",
            detail:
              `The reflection was better than the worst vertex but not than the second, so the ` +
              `step was halved back toward the centroid, reaching ` +
              `${contracted.value.toPrecision(5)}.`,
          };
        } else {
          shrinkSimplex();
        }
      } else {
        // Inside contraction: the reflection was worse than the vertex it replaced. The minimum
        // is probably inside the triangle, so pull toward the centroid on the near side.
        const contracted = objective.at(
          cx + params.contraction * (worst.x - cx),
          cy + params.contraction * (worst.y - cy),
        );

        if (contracted.value < worst.value) {
          simplex = [best, second, contracted];
          phase = {
            id: "nm-contraction-inside",
            label: "Inside contraction",
            detail:
              `Reflecting made things worse, so the minimum is likely inside the triangle. The ` +
              `worst vertex was pulled halfway to the centroid, reaching ` +
              `${contracted.value.toPrecision(5)}.`,
          };
        } else {
          shrinkSimplex();
        }
      }

      simplex.sort(byValue);
      checkTermination();
      state = snapshot();
      return state;
    },
  };
}
