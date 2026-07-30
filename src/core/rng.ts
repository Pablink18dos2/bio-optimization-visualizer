/**
 * Seeded pseudo-random number generator.
 *
 * `Math.random` is banned everywhere in `src/core`. A run has to be reproducible from its seed:
 * that is what lets the user compare two algorithms fairly, what makes "Reset" replay the same
 * run, and what stops the tests from being coin flips. Every source of randomness in an
 * optimizer comes through here.
 *
 * Rolling a *new* seed is a user action, not an algorithm's business, so it lives in `src/ui`
 * where `Math.random` is allowed.
 */

export interface Rng {
  /** Uniform in [0, 1). */
  next(): number;
  /** Uniform in [min, max). */
  between(min: number, max: number): number;
}

/**
 * mulberry32: 32 bits of state, a 2^32 period, and a distribution far better than a
 * visualization needs. Picked over anything stronger because it is ten lines with no
 * dependencies and produces the identical sequence on every machine and every browser —
 * which is the entire requirement.
 */
export function createRng(seed: number): Rng {
  let state = seed | 0;

  const next = (): number => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  return {
    next,
    between: (min: number, max: number): number => min + next() * (max - min),
  };
}
