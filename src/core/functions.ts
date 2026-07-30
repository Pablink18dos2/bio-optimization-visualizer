/**
 * Benchmark functions.
 *
 * Task 2 turns this into the full catalogue (Sphere, Rosenbrock, Rastrigin, Ackley,
 * Himmelblau), each with its domain, known optima and description. For now it holds the one
 * function needed to prove the toolchain runs end to end.
 *
 * Everything in `src/core` is pure: no DOM, no canvas, no timers, no `Math.random`.
 */

/** Half-width of the square domain the sphere function is explored over. */
export const SPHERE_BOUND = 5.12;

/**
 * Sphere function: convex and unimodal, with its global minimum f(0, 0) = 0.
 * The sanity check of the catalogue — every optimizer should solve it.
 */
export function sphere(x: number, y: number): number {
  return x * x + y * y;
}
