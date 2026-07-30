/**
 * The optimizer contract.
 *
 * Every optimizer is a **step generator**: `step()` advances exactly one iteration and returns
 * the new state. The animation loop calls it on a timer, the Step button calls it once, and a
 * test calls it a thousand times with no browser in sight. One code path, so pause and play
 * cannot drift apart.
 *
 * The state carries what the renderer, the chart and the narrator need, and nothing else.
 */

export interface Evaluated {
  readonly x: number;
  readonly y: number;
  readonly value: number;
}

/** A population member. Velocity is here because the renderer can draw it. */
export interface Agent extends Evaluated {
  readonly vx: number;
  readonly vy: number;
}

/**
 * What the narrator says about the iteration that just ran.
 *
 * The vocabulary belongs to the algorithm, not to the UI: an optimizer knows what it just did
 * and the panel only presents it. `id` is stable so the renderer can highlight the matching
 * element on the canvas.
 */
export interface Phase {
  readonly id: string;
  readonly label: string;
  /** One sentence, using this iteration's actual numbers rather than a generic description. */
  readonly detail: string;
}

export type OptimizerId = "bat" | "nelder-mead" | "hybrid";

/**
 * `simplex-collapsed` is not a failure to report quietly: it is Nelder-Mead announcing that it
 * has squeezed itself onto a point and cannot move again. On Rastrigin that point is usually the
 * wrong minimum, which is the entire argument for pairing it with a global search.
 */
export type TerminationReason = "max-iterations" | "tolerance" | "simplex-collapsed";

export interface OptimizerState {
  readonly optimizer: OptimizerId;
  readonly iteration: number;
  /** Objective-function calls spent so far. The metric the whole comparison rests on. */
  readonly evaluations: number;
  readonly best: Evaluated;
  /** The population. Empty for optimizers that do not have one. */
  readonly agents: readonly Agent[];
  /** The active simplex, or null when no local search is running. */
  readonly simplex: readonly Evaluated[] | null;
  readonly phase: Phase;
  readonly done: boolean;
  readonly reason: TerminationReason | null;
}

export interface Optimizer {
  readonly state: OptimizerState;
  /**
   * Advances exactly one iteration and returns the new state. Calling it after the run has
   * finished is a no-op that returns the final state, so the animation loop needs no guard.
   */
  step(): OptimizerState;
}
