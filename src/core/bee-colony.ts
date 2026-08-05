/**
 * The Artificial Bee Colony (Karaboga, 2005) as a step generator.
 *
 * A colony keeps a fixed number of *food sources* — one per employed bee — and works them in
 * three phases per cycle:
 *
 * 1. **Employed bees.** Each bee probes near its own source by mixing it with a randomly chosen
 *    other source, and keeps the new spot only if it is better.
 * 2. **Onlooker bees.** Back at the hive the bees dance, and onlookers pick which source to visit
 *    by roulette on that dance. Good sources get visited more, so the colony crowds around
 *    promise without ever being told to.
 * 3. **Scouts.** A source that has resisted `limit` attempts is abandoned outright and replaced
 *    by a random one somewhere else in the domain.
 *
 * That third phase is the whole reason this algorithm is in the app. The Bat Algorithm has no
 * way to give up: once its swarm collapses, it stays collapsed for the rest of the run. A colony
 * that abandons a dead source and restarts it elsewhere cannot stall in the same way — it is the
 * escape hatch the swarm is missing, built into the method rather than bolted on like the
 * hybrid's local search.
 *
 * ## Four details that implementations routinely get wrong
 *
 * 1. **Exactly one dimension is perturbed per candidate.** `v_ij = x_ij + φ(x_ij − x_kj)` moves
 *    coordinate `j` and leaves the rest alone. Perturbing every dimension turns the method into
 *    a different, much less effective algorithm.
 * 2. **The roulette runs on transformed fitness, not on the objective.** `1/(1+f)` for `f ≥ 0`
 *    and `1+|f|` for `f < 0`. Three terrains in this app have negative minima, so the second
 *    branch is not hypothetical.
 * 3. **The step size is dimensionless and needs no tuning.** `φ` is in [−1, 1] and it multiplies
 *    the *distance to another source*, which is already in world units. The colony's step
 *    therefore shrinks by itself as the sources converge — which is exactly the mechanism the
 *    Bat Algorithm lacks, where the walk is scaled by a loudness that only decays on success.
 * 4. **At most one source is abandoned per cycle**, the stalest one. Abandoning every expired
 *    source at once would restart half the colony in a single frame.
 *
 * Pure: no DOM, no timers, and randomness only from the injected seeded RNG.
 */

import { clamp } from "./objective";
import type { Objective } from "./objective";
import type { Rng } from "./rng";
import type {
  Agent,
  Evaluated,
  Optimizer,
  OptimizerState,
  Phase,
  TerminationReason,
} from "./types";

export interface BeeColonyParams {
  /** Food sources. There is one employed bee per source and one onlooker per source. */
  readonly foodSources: number;
  /** Failed attempts a source survives before a scout abandons it. */
  readonly limit: number;
  readonly maxIterations: number;
  readonly tolerance: number;
}

export const BEE_COLONY_DEFAULTS: BeeColonyParams = {
  foodSources: 20,
  // Karaboga's own rule of thumb is sources × dimensions, which is 40 here for a 2D problem.
  limit: 40,
  maxIterations: 250,
  tolerance: 1e-6,
};

interface Source {
  x: number;
  y: number;
  value: number;
  /** Last accepted displacement, for pointing the bee where it went. */
  dx: number;
  dy: number;
  /** Consecutive failed attempts. Reaching `limit` gets the source abandoned. */
  trials: number;
}

const INITIAL_PHASE: Phase = {
  id: "bee-init",
  label: "Colony scattered",
  detail: "Every food source is a random spot in the domain, with one employed bee working it.",
};

/**
 * Karaboga's fitness transform: a minimisation objective turned into something a roulette wheel
 * can spin on, where bigger always means better and nothing is ever negative.
 */
export function beeFitness(value: number): number {
  return value >= 0 ? 1 / (1 + value) : 1 + Math.abs(value);
}

export function createBeeColonyOptimizer(
  objective: Objective,
  params: BeeColonyParams,
  rng: Rng,
): Optimizer {
  if (params.foodSources < 2) {
    throw new Error(
      `Need at least two food sources — a bee mixes its own with another's, got ${params.foodSources}`,
    );
  }
  if (params.limit < 1) {
    throw new Error(`Limit must be at least 1, got ${params.limit}`);
  }

  const { min, max } = objective.fn.domain;
  const target = objective.fn.optimalValue + params.tolerance;

  const sources: Source[] = [];
  let best: Evaluated = { x: min, y: min, value: Number.POSITIVE_INFINITY };

  const remember = (point: Evaluated): void => {
    if (point.value < best.value) {
      best = point;
    }
  };

  for (let i = 0; i < params.foodSources; i += 1) {
    const point = objective.at(rng.between(min, max), rng.between(min, max));
    sources.push({ x: point.x, y: point.y, value: point.value, dx: 0, dy: 0, trials: 0 });
    remember(point);
  }

  let iteration = 0;
  let phase = INITIAL_PHASE;
  let reason: TerminationReason | null = null;

  const at = (index: number): Source => {
    const source = sources[index];
    if (!source) {
      throw new Error(`The colony lost food source ${index}`);
    }
    return source;
  };

  /**
   * Works one source: mix it with a randomly chosen other one along a single axis, and keep the
   * result only if it is better. Costs exactly one evaluation either way.
   */
  const forage = (index: number): boolean => {
    const source = at(index);

    // A partner that is not the bee's own source, drawn without a rejection loop.
    let partnerIndex = Math.floor(rng.next() * (sources.length - 1));
    if (partnerIndex >= index) {
      partnerIndex += 1;
    }
    const partner = at(partnerIndex);

    const alongX = rng.next() < 0.5;
    const phi = rng.between(-1, 1);

    const candidate = objective.at(
      alongX ? source.x + phi * (source.x - partner.x) : source.x,
      alongX ? source.y : source.y + phi * (source.y - partner.y),
    );

    if (candidate.value < source.value) {
      source.dx = candidate.x - source.x;
      source.dy = candidate.y - source.y;
      source.x = candidate.x;
      source.y = candidate.y;
      source.value = candidate.value;
      source.trials = 0;
      remember(candidate);
      return true;
    }

    source.trials += 1;
    return false;
  };

  const snapshot = (): OptimizerState => ({
    optimizer: "bee-colony",
    iteration,
    evaluations: objective.evaluations,
    best,
    agents: sources.map(
      (source): Agent => ({
        x: source.x,
        y: source.y,
        value: source.value,
        vx: source.dx,
        vy: source.dy,
        exhaustion: clamp(source.trials / params.limit, 0, 1),
      }),
    ),
    simplex: null,
    phase,
    done: reason !== null,
    reason,
  });

  const checkTermination = (): void => {
    if (best.value <= target) {
      reason = "tolerance";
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

      // --- Employed bees: one per source, each working its own ---
      let improvedByEmployed = 0;
      for (let i = 0; i < sources.length; i += 1) {
        if (forage(i)) {
          improvedByEmployed += 1;
        }
      }

      // --- Onlookers: the dance decides where they go ---
      const fitness = sources.map((source) => beeFitness(source.value));
      const totalFitness = fitness.reduce((sum, value) => sum + value, 0);

      let improvedByOnlookers = 0;
      const visits = new Array<number>(sources.length).fill(0);

      for (let n = 0; n < sources.length; n += 1) {
        // Roulette on the dance. A colony whose sources all score zero would spin forever, so
        // fall back to a uniform pick rather than looping.
        let chosen = sources.length - 1;
        if (totalFitness > 0) {
          let ticket = rng.next() * totalFitness;
          for (let i = 0; i < fitness.length; i += 1) {
            ticket -= fitness[i] ?? 0;
            if (ticket <= 0) {
              chosen = i;
              break;
            }
          }
        } else {
          chosen = Math.floor(rng.next() * sources.length);
        }

        visits[chosen] = (visits[chosen] ?? 0) + 1;
        if (forage(chosen)) {
          improvedByOnlookers += 1;
        }
      }

      // --- Scouts: abandon the single stalest source, if it has run out of patience ---
      let scouted: { index: number; from: Evaluated } | null = null;
      let stalest = 0;
      for (let i = 1; i < sources.length; i += 1) {
        if (at(i).trials > at(stalest).trials) {
          stalest = i;
        }
      }

      if (at(stalest).trials >= params.limit) {
        const abandoned = at(stalest);
        const from = { x: abandoned.x, y: abandoned.y, value: abandoned.value };
        const point = objective.at(rng.between(min, max), rng.between(min, max));

        abandoned.x = point.x;
        abandoned.y = point.y;
        abandoned.value = point.value;
        abandoned.dx = 0;
        abandoned.dy = 0;
        abandoned.trials = 0;
        remember(point);

        scouted = { index: stalest, from };
      }

      const busiest = visits.reduce((most, count) => Math.max(most, count), 0);
      const improved = improvedByEmployed + improvedByOnlookers;

      phase = scouted
        ? {
            // The event that makes this algorithm different from the Bat Algorithm, so it gets
            // its own phase rather than being a footnote on a busy cycle.
            id: "bee-scout",
            label: "Source abandoned",
            detail:
              `A source went ${params.limit} attempts without improving, so a scout gave up on ` +
              `it at ${scouted.from.value.toPrecision(5)} and started again somewhere random. ` +
              `Nothing in the Bat Algorithm can do this — that swarm, once collapsed, stays ` +
              `collapsed.`,
          }
        : {
            id: "bee-cycle",
            label: "Foraging cycle",
            detail:
              `${improvedByEmployed} of ${sources.length} employed bees improved their own ` +
              `source; the onlookers' dance sent ${busiest} of them to the single most promising ` +
              `one and found ${improvedByOnlookers} more improvements. ` +
              (improved === 0
                ? "Nothing moved, so every source is one attempt closer to being abandoned."
                : `${improved} in total.`),
          };

      checkTermination();
      state = snapshot();
      return state;
    },
  };
}
