/**
 * The Bat Algorithm (Yang, 2010) as a step generator.
 *
 * Each bat carries a position, a velocity, a loudness and a pulse emission rate. Per iteration
 * it picks a random frequency, accelerates relative to the best bat, and then — depending on
 * its pulse rate — either flies to where its velocity took it or takes a short random walk
 * around the current best. A move is accepted only if it improves the bat and a loudness roll
 * lets it through. Accepted bats get quieter and pulse faster, so the search tightens as it goes.
 *
 * ## Three places the paper leaves a choice, and what this implementation does
 *
 * 1. **What a candidate has to beat.** The paper's pseudocode accepts when `rand < Aᵢ` *and*
 *    the candidate beats the *global* best. Taken literally almost nothing is ever accepted and
 *    the swarm freezes on screen — which would teach the wrong lesson. This implementation uses
 *    the widely-used reading: the candidate has to beat *that bat's own* current value. The
 *    global best is then updated separately.
 *
 * 2. **Velocity is unbounded in the paper.** `v += (x - x*)·f` points *away* from the best (the
 *    paper's sign, kept here), and since a bat's position only moves when a candidate is
 *    accepted, a stuck bat accumulates velocity every iteration without ever spending it.
 *    Within a few iterations its candidates are generated far outside the domain, get clamped
 *    to the wall, and are rejected forever. So velocity is clamped to a fraction of the domain
 *    span — the same fix PSO calls Vmax — and the component that pushed a bat into a wall is
 *    zeroed rather than left pressing against it.
 *
 * 3. **The local walk step size is dimensionless in the paper** (`x* + ε·A`), which means the
 *    same loudness would step a fifth as far across Rosenbrock's domain as across Rastrigin's.
 *    Here the step is a fraction of the domain span, so a parameter means the same thing
 *    whichever function is loaded.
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

export interface BatParams {
  readonly populationSize: number;
  /** Frequency range the bats draw from. Higher frequency means a harder acceleration. */
  readonly frequencyMin: number;
  readonly frequencyMax: number;
  /** A⁰ — how far a local walk reaches at the start. Decays by `loudnessDecay` on acceptance. */
  readonly initialLoudness: number;
  /**
   * r⁰ in the paper, but it is the value the pulse rate *climbs toward*, not where it starts:
   * `r(t) = r⁰(1 − e^(−γt))` begins at zero. Higher means fewer local walks late in the run.
   */
  readonly pulseRateLimit: number;
  /** α — loudness multiplier applied whenever a bat's move is accepted. */
  readonly loudnessDecay: number;
  /** γ — how fast the pulse rate climbs toward its limit. */
  readonly pulseGrowth: number;
  /** Local walk reach at full loudness, as a fraction of the domain span. */
  readonly localWalkScale: number;
  /** Velocity ceiling per axis, as a fraction of the domain span. See note 2 above. */
  readonly velocityLimit: number;
  readonly maxIterations: number;
  /** Stop once the best value is this close to the function's known optimum. */
  readonly tolerance: number;
}

export const BAT_DEFAULTS: BatParams = {
  populationSize: 25,
  frequencyMin: 0,
  frequencyMax: 2,
  initialLoudness: 0.9,
  pulseRateLimit: 0.6,
  loudnessDecay: 0.9,
  pulseGrowth: 0.9,
  localWalkScale: 0.04,
  velocityLimit: 0.15,
  maxIterations: 250,
  tolerance: 1e-6,
};

interface Bat {
  x: number;
  y: number;
  value: number;
  vx: number;
  vy: number;
  loudness: number;
  pulseRate: number;
}

export interface BatOptimizer extends Optimizer {
  /**
   * Hands the swarm a point discovered somewhere else. If it beats the best bat, that bat moves
   * there; otherwise nothing happens. Returns whether it was taken.
   *
   * This is the only door the hybrid needs into the swarm, and it is deliberately narrow: the
   * hybrid can improve a bat, and can do nothing else. Velocity is left alone — the refinement
   * moves the bat a very short distance, so whatever it was doing before is still roughly true,
   * and rewriting it would be the hybrid inventing swarm behaviour of its own.
   */
  offerToBest(point: Evaluated): boolean;
}

const INITIAL_PHASE: Phase = {
  id: "bat-init",
  label: "Roost scattered",
  detail: "The bats are placed at random across the domain, at rest and at full loudness.",
};

export function createBatOptimizer(
  objective: Objective,
  params: BatParams,
  rng: Rng,
): BatOptimizer {
  if (params.populationSize < 1) {
    throw new Error(`Need at least one bat, got ${params.populationSize}`);
  }

  const { min, max } = objective.fn.domain;
  const span = max - min;
  const walkReach = params.localWalkScale * span;
  const speedLimit = params.velocityLimit * span;
  const target = objective.fn.optimalValue + params.tolerance;

  const bats: Bat[] = [];

  // The best *occupied* position, not the best ever evaluated. A candidate that beats the global
  // best but loses its loudness roll is genuinely discarded — that is the algorithm, and a
  // marker sitting where no bat stands would be a lie about the swarm's state.
  let best: Evaluated = { x: min, y: min, value: Number.POSITIVE_INFINITY };

  for (let i = 0; i < params.populationSize; i += 1) {
    const point = objective.at(rng.between(min, max), rng.between(min, max));
    bats.push({
      x: point.x,
      y: point.y,
      value: point.value,
      vx: 0,
      vy: 0,
      loudness: params.initialLoudness,
      pulseRate: 0,
    });
    if (point.value < best.value) {
      best = point;
    }
  }

  let iteration = 0;
  let phase = INITIAL_PHASE;
  let reason: TerminationReason | null = null;

  const snapshot = (): OptimizerState => ({
    optimizer: "bat",
    iteration,
    evaluations: objective.evaluations,
    best,
    agents: bats.map(
      (bat): Agent => ({ x: bat.x, y: bat.y, value: bat.value, vx: bat.vx, vy: bat.vy }),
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

    offerToBest(point: Evaluated): boolean {
      let leader = bats[0];
      if (!leader) {
        return false;
      }
      for (const bat of bats) {
        if (bat.value < leader.value) {
          leader = bat;
        }
      }

      if (!(point.value < leader.value)) {
        return false;
      }

      leader.x = point.x;
      leader.y = point.y;
      leader.value = point.value;
      best = { x: point.x, y: point.y, value: point.value };

      checkTermination();
      state = snapshot();
      return true;
    },

    step(): OptimizerState {
      if (reason !== null) {
        return state;
      }

      iteration += 1;

      // One shared mean loudness per iteration, as in the paper: the walk reach is a property
      // of the roost, not of the individual bat taking the walk.
      const meanLoudness =
        bats.reduce((total, bat) => total + bat.loudness, 0) / bats.length;
      const reach = meanLoudness * walkReach;

      let walked = 0;
      let accepted = 0;

      for (const bat of bats) {
        const frequency = rng.between(params.frequencyMin, params.frequencyMax);

        // The paper's sign: acceleration points away from the best bat.
        let vx = clamp(bat.vx + (bat.x - best.x) * frequency, -speedLimit, speedLimit);
        let vy = clamp(bat.vy + (bat.y - best.y) * frequency, -speedLimit, speedLimit);

        const flightX = bat.x + vx;
        const flightY = bat.y + vy;

        // Zero whichever component drove the bat into a wall, so it stops pressing on it.
        // Judged on the flight, not on wherever a local walk might land instead.
        if (flightX <= min || flightX >= max) {
          vx = 0;
        }
        if (flightY <= min || flightY >= max) {
          vy = 0;
        }

        bat.vx = vx;
        bat.vy = vy;

        let cx = flightX;
        let cy = flightY;

        if (rng.next() > bat.pulseRate) {
          // Quiet bat: abandon the flight and probe around the best instead.
          walked += 1;
          cx = best.x + rng.between(-1, 1) * reach;
          cy = best.y + rng.between(-1, 1) * reach;
        }

        // The single evaluation this bat spends this iteration. Clamped inside `at`.
        const candidate = objective.at(cx, cy);

        if (rng.next() < bat.loudness && candidate.value <= bat.value) {
          bat.x = candidate.x;
          bat.y = candidate.y;
          bat.value = candidate.value;
          bat.loudness *= params.loudnessDecay;
          bat.pulseRate =
            params.pulseRateLimit * (1 - Math.exp(-params.pulseGrowth * iteration));
          accepted += 1;

          if (candidate.value < best.value) {
            best = candidate;
          }
        }
      }

      const spread =
        bats.reduce((total, bat) => total + Math.hypot(bat.x - best.x, bat.y - best.y), 0) /
        bats.length;

      phase =
        accepted === 0
          ? {
              // Not a failure state — the honest one. Once the roost has collapsed onto the
              // best, its random walks are coarser than the cluster they are probing, so almost
              // nothing improves. This is the stall a local search is there to fix, and saying
              // so is the whole didactic point of the hybrid.
              id: "bat-stall",
              label: "Stalled",
              detail:
                `No bat improved on its own position. The roost has collapsed to within ` +
                `${spread.toFixed(3)} units of the best, while its walks still reach ` +
                `${reach.toFixed(3)} — too coarse to refine what it has already found.`,
            }
          : {
              id: "bat-sweep",
              label: "Echolocation sweep",
              detail:
                `${accepted} of ${bats.length} bats improved and were accepted; ` +
                `${walked} gave up the flight to probe around the best. ` +
                `Mean loudness ${meanLoudness.toFixed(3)}, so a local walk reaches ` +
                `${reach.toFixed(3)} units.`,
            };

      checkTermination();
      state = snapshot();
      return state;
    },
  };
}
