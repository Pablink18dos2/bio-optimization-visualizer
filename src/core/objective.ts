/**
 * The objective function, wrapped so that every call is counted and every point is inside the
 * domain.
 *
 * There is exactly one of these per run, and the hybrid hands the *same* instance to both of
 * its optimizers. That is what makes the comparison honest: one Bat iteration costs a whole
 * population of evaluations while one Nelder-Mead iteration costs one or two, so counting
 * iterations would flatter the local search enormously. Evaluations are the currency.
 *
 * Clamping lives here too, so "no agent ever leaves the domain" is a property of the objective
 * rather than a discipline each optimizer has to remember.
 */

import type { BenchmarkFunction } from "./functions";
import type { Evaluated } from "./types";

export function clamp(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value;
}

export interface Objective {
  readonly fn: BenchmarkFunction;
  /** Calls made so far. */
  readonly evaluations: number;
  /** Clamps the point into the domain, evaluates it, counts the call. */
  at(x: number, y: number): Evaluated;
}

export function createObjective(fn: BenchmarkFunction): Objective {
  const { min, max } = fn.domain;
  let evaluations = 0;

  return {
    fn,
    get evaluations(): number {
      return evaluations;
    },
    at(x: number, y: number): Evaluated {
      const cx = clamp(x, min, max);
      const cy = clamp(y, min, max);
      evaluations += 1;
      return { x: cx, y: cy, value: fn.evaluate(cx, cy) };
    },
  };
}
