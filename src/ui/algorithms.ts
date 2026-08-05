/**
 * The algorithm registry the selector and the parameter panel read from.
 *
 * Each entry holds its own live parameters and exposes them as a flat list of fields, so the
 * panel can build itself without knowing that a Bat has a loudness and a simplex has a
 * reflection coefficient. Generics across three different parameter shapes would buy nothing
 * here except noise.
 *
 * Every description below is written once and bound twice — the hybrid drives a real swarm and a
 * real simplex, so it exposes the same knobs, reached through its nested parameters. A field that
 * meant something subtly different in the hybrid than on its own would be a trap.
 *
 * Every field carries a one-line description. That is not decoration: this is a teaching tool,
 * and an unexplained greek letter teaches nothing.
 */

import { BAT_DEFAULTS, createBatOptimizer } from "../core/bat";
import { BEE_COLONY_DEFAULTS, createBeeColonyOptimizer } from "../core/bee-colony";
import { HYBRID_DEFAULTS, createHybridOptimizer, hybridStepBudget } from "../core/hybrid";
import type { HybridParams } from "../core/hybrid";
import { NELDER_MEAD_DEFAULTS, createNelderMeadOptimizer } from "../core/nelder-mead";
import type { Objective } from "../core/objective";
import type { Rng } from "../core/rng";
import type { Optimizer, OptimizerId } from "../core/types";

export interface ParamField {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly description: string;
  /** Section heading this field sits under. Fields sharing a group must be adjacent. */
  readonly group?: string;
  read(): number;
  write(value: number): void;
  format(value: number): string;
}

/** One numbered step of the "how it works" explanation. */
export interface ExplanationStep {
  readonly title: string;
  readonly body: string;
}

export interface Explanation {
  /** What the method is, in a sentence or two, before any of the machinery. */
  readonly premise: string;
  /** What one iteration actually does, in order. */
  readonly steps: readonly ExplanationStep[];
  /** The honest bit: where it falls down, and why. */
  readonly weakness: string;
}

export interface AlgorithmController {
  readonly id: OptimizerId;
  readonly name: string;
  /** One line for the panel: what this one is good at and what it is not. */
  readonly summary: string;
  readonly explanation: Explanation;
  readonly fields: readonly ParamField[];
  stepBudget(): number;
  create(objective: Objective, rng: Rng): Optimizer;
  restoreDefaults(): void;
}

const integer = (value: number): string => String(Math.round(value));
const decimal =
  (places: number) =>
  (value: number): string =>
    value.toFixed(places);
const exponent = (value: number): string => `1e${Math.round(value)}`;

interface FieldSpec {
  readonly label: string;
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly description: string;
  readonly format?: (value: number) => string;
}

const grouped = (spec: FieldSpec, group: string): FieldSpec & { group: string } => ({
  ...spec,
  group,
});

/** Builds a field over one numeric key of a flat parameter object held in a box. */
function field<P extends object, K extends keyof P & string>(
  box: { current: P },
  key: K,
  spec: FieldSpec & { group?: string },
): ParamField {
  return {
    label: spec.label,
    min: spec.min,
    max: spec.max,
    step: spec.step,
    description: spec.description,
    ...(spec.group === undefined ? {} : { group: spec.group }),
    format: spec.format ?? decimal(2),
    read: () => box.current[key] as number,
    write: (value: number) => {
      box.current = { ...box.current, [key]: value };
    },
  };
}

/** Same, but over a nested parameter object — the hybrid holds a whole BatParams inside it. */
function nestedField<P extends object, N extends keyof P & string, K extends keyof P[N] & string>(
  box: { current: P },
  outer: N,
  key: K,
  spec: FieldSpec & { group?: string },
): ParamField {
  return {
    label: spec.label,
    min: spec.min,
    max: spec.max,
    step: spec.step,
    description: spec.description,
    ...(spec.group === undefined ? {} : { group: spec.group }),
    format: spec.format ?? decimal(2),
    read: () => box.current[outer][key] as number,
    write: (value: number) => {
      box.current = {
        ...box.current,
        [outer]: { ...box.current[outer], [key]: value },
      };
    },
  };
}

// --- The specs, written once ------------------------------------------------

const BAT_SPECS = {
  populationSize: {
    label: "Bats",
    min: 1,
    max: 80,
    step: 1,
    description: "How many bats are in the roost. Every one costs an evaluation per iteration.",
    format: integer,
  },
  frequencyMax: {
    label: "Max frequency",
    min: 0.5,
    max: 5,
    step: 0.1,
    description: "The hardest a bat can accelerate away from the current best in one step.",
  },
  initialLoudness: {
    label: "Loudness A⁰",
    min: 0.1,
    max: 1,
    step: 0.05,
    description:
      "How far a local walk reaches at the start, and how readily a move is accepted. Both shrink as bats succeed.",
  },
  pulseRateLimit: {
    label: "Pulse rate r⁰",
    min: 0,
    max: 1,
    step: 0.05,
    description:
      "The rate the pulse climbs toward, starting from zero. Higher means fewer local walks late in the run.",
  },
  loudnessDecay: {
    label: "Loudness decay α",
    min: 0.5,
    max: 0.99,
    step: 0.01,
    description: "Multiplies a bat's loudness each time one of its moves is accepted.",
  },
  pulseGrowth: {
    label: "Pulse growth γ",
    min: 0.1,
    max: 2,
    step: 0.1,
    description: "How fast the pulse rate climbs toward its limit.",
  },
  localWalkScale: {
    label: "Local walk reach",
    min: 0.005,
    max: 0.25,
    step: 0.005,
    description:
      "How far a local walk probes around the best bat, as a fraction of the domain. Too coarse and nothing is ever accepted.",
    format: decimal(3),
  },
  velocityLimit: {
    label: "Speed limit",
    min: 0.02,
    max: 0.6,
    step: 0.02,
    description:
      "Ceiling on a bat's velocity per axis, as a fraction of the domain. Without it the swarm flies off the map and freezes.",
  },
  maxIterations: {
    label: "Max iterations",
    min: 25,
    max: 1000,
    step: 25,
    description: "The iteration budget. The run stops here if the tolerance is never reached.",
    format: integer,
  },
} satisfies Record<string, FieldSpec>;

const NM_SPECS = {
  initialSimplexSize: {
    label: "Starting triangle",
    min: 0.005,
    max: 0.3,
    step: 0.005,
    description:
      "Side of the first triangle, as a fraction of the domain. Bigger than the bumps in the landscape and the method stops being local at all.",
    format: decimal(3),
  },
  reflection: {
    label: "Reflection α",
    min: 0.2,
    max: 2,
    step: 0.1,
    description: "How far past the centroid the worst vertex is thrown.",
  },
  expansion: {
    label: "Expansion γ",
    min: 1.1,
    max: 4,
    step: 0.1,
    description: "How much further to go when a reflection beats the best vertex.",
  },
  contraction: {
    label: "Contraction ρ",
    min: 0.1,
    max: 0.9,
    step: 0.05,
    description: "How far back toward the centroid to pull when a reflection disappoints.",
  },
  shrink: {
    label: "Shrink σ",
    min: 0.1,
    max: 0.9,
    step: 0.05,
    description: "How far the whole triangle pulls toward its best vertex when nothing worked.",
  },
  maxIterations: {
    label: "Max iterations",
    min: 25,
    max: 1000,
    step: 25,
    description:
      "The iteration budget. Usually irrelevant — the triangle collapses long before it.",
    format: integer,
  },
} satisfies Record<string, FieldSpec>;

/** Tolerance is a power of ten, so the slider moves in exponents rather than in millionths. */
function toleranceField<P extends { tolerance: number }>(
  box: { current: P },
  group?: string,
): ParamField {
  return {
    label: "Tolerance",
    min: -10,
    max: -1,
    step: 1,
    description: "How close to the known optimum counts as solved, and stops the run.",
    ...(group === undefined ? {} : { group }),
    format: exponent,
    read: () => Math.round(Math.log10(box.current.tolerance)),
    write: (value) => {
      box.current = { ...box.current, tolerance: 10 ** value };
    },
  };
}

// --- Controllers -------------------------------------------------------------

function batController(): AlgorithmController {
  const box = { current: BAT_DEFAULTS };

  return {
    id: "bat",
    name: "Bat Algorithm",
    summary:
      "A swarm that echolocates its way toward the best bat it has found. Finds the right region, then stalls in it.",
    explanation: {
      premise:
        "Yang's Bat Algorithm (2010) imagines a roost hunting by echolocation. Every bat carries a position, a velocity, a loudness and a pulse rate, and the colony steers itself by whichever bat is currently doing best.",
      steps: [
        {
          title: "Pick a frequency and fly",
          body: "Each bat draws a random frequency and accelerates relative to the best bat, then moves by its new velocity.",
        },
        {
          title: "Or give up and probe the leader",
          body: "A bat whose pulse rate is low abandons that flight and instead takes a short random step around the best position found so far. Early on this happens almost every iteration.",
        },
        {
          title: "Accept only if it improved",
          body: "The new spot is kept only if it beats the bat's own value and a random roll comes in under its loudness. Otherwise the bat stays where it was.",
        },
        {
          title: "Get quieter, pulse faster",
          body: "A bat that succeeded turns its loudness down and its pulse rate up, so its probing gets finer and rarer as the run goes on.",
        },
      ],
      weakness:
        "It has no way to give up. Once the roost has collapsed onto one spot, its random walks are coarser than the cluster they are probing, so nothing is ever accepted — and because loudness only decays on acceptance, the walk never shrinks to fit. Measured here, the swarm stops moving after about 25 iterations and never recovers.",
    },
    stepBudget: () => box.current.maxIterations,
    create: (objective, rng) => createBatOptimizer(objective, box.current, rng),
    restoreDefaults: () => {
      box.current = BAT_DEFAULTS;
    },
    fields: [
      field(box, "populationSize", BAT_SPECS.populationSize),
      field(box, "frequencyMax", BAT_SPECS.frequencyMax),
      field(box, "initialLoudness", BAT_SPECS.initialLoudness),
      field(box, "pulseRateLimit", BAT_SPECS.pulseRateLimit),
      field(box, "loudnessDecay", BAT_SPECS.loudnessDecay),
      field(box, "pulseGrowth", BAT_SPECS.pulseGrowth),
      field(box, "localWalkScale", BAT_SPECS.localWalkScale),
      field(box, "velocityLimit", BAT_SPECS.velocityLimit),
      field(box, "maxIterations", BAT_SPECS.maxIterations),
      toleranceField(box),
    ],
  };
}

function nelderMeadController(): AlgorithmController {
  const box = { current: NELDER_MEAD_DEFAULTS };

  return {
    id: "nelder-mead",
    name: "Nelder-Mead",
    summary:
      "A triangle that reflects, stretches and squeezes downhill. Refines beautifully and explores not at all.",
    explanation: {
      premise:
        "Nelder and Mead's simplex method (1965) is not bio-inspired and not random. It keeps one more point than there are dimensions — a triangle, here — and repeatedly throws its worst corner through the middle of the others, stretching when that pays off and pulling in when it does not.",
      steps: [
        {
          title: "Order and reflect",
          body: "Sort the three corners best to worst, take the midpoint of the better two, and throw the worst corner straight through it to the other side.",
        },
        {
          title: "Expand if that went well",
          body: "If the reflected point beats everything, try going twice as far. Keep whichever of the two is better.",
        },
        {
          title: "Contract if it did not",
          body: "If the reflection is no better than the second-worst corner, pull it halfway back toward the middle instead — from outside if the reflection helped a little, from inside if it made things worse.",
        },
        {
          title: "Shrink as a last resort",
          body: "If nothing along that line helps, drag the whole triangle halfway toward its best corner and start again from there.",
        },
      ],
      weakness:
        "It only ever moves downhill from where it started, so it finds whichever dip it happened to land in and squeezes itself onto a point there. On a rippled landscape that is almost never the right dip. It is also extremely cheap — Sphere in about fifty evaluations against the swarm's six thousand — which is exactly why it is worth pairing with something that explores.",
    },
    stepBudget: () => box.current.maxIterations,
    create: (objective, rng) => createNelderMeadOptimizer(objective, box.current, rng),
    restoreDefaults: () => {
      box.current = NELDER_MEAD_DEFAULTS;
    },
    fields: [
      field(box, "initialSimplexSize", NM_SPECS.initialSimplexSize),
      field(box, "reflection", NM_SPECS.reflection),
      field(box, "expansion", NM_SPECS.expansion),
      field(box, "contraction", NM_SPECS.contraction),
      field(box, "shrink", NM_SPECS.shrink),
      field(box, "maxIterations", NM_SPECS.maxIterations),
      toleranceField(box),
    ],
  };
}

const SCHEDULE = "Schedule";
const SWARM = "Swarm";
const LOCAL = "Local search";

function hybridController(): AlgorithmController {
  const box = { current: HYBRID_DEFAULTS };

  // The hybrid runs a real swarm and a real simplex, so it exposes both sets in full. Two of
  // Nelder-Mead's own parameters are deliberately absent: its iteration budget and its tolerance
  // are overridden by Refinement length, and a slider that did nothing would be worse than none.
  const nested = <N extends keyof HybridParams & string, K extends keyof HybridParams[N] & string>(
    outer: N,
    key: K,
    spec: FieldSpec,
    group: string,
  ): ParamField => nestedField<HybridParams, N, K>(box, outer, key, grouped(spec, group));

  return {
    id: "hybrid",
    name: "Hybrid (Bat + Nelder-Mead)",
    summary:
      "The swarm searches; every few dozen iterations a simplex opens over the best bat and refines it. A few percent of the evaluations, spent where they count.",
    explanation: {
      premise:
        "A memetic hybrid: the Bat Algorithm with Nelder-Mead bolted on as a local search. It invents no search of its own — it runs the two above, unchanged, and decides when to hand over.",
      steps: [
        {
          title: "Let the swarm work",
          body: "The roost runs exactly as it does on its own, for as many iterations as the schedule says.",
        },
        {
          title: "Open a simplex on the leader",
          body: "A small triangle opens around the best bat. The Local search panel magnifies it, because at a tenth of a unit across it is about six pixels on the map.",
        },
        {
          title: "Refine, then hand back",
          body: "The triangle runs its own iterations, and the improved point is offered back to the swarm. If it beats the best bat, that bat moves there and the roost carries on from somewhere it could not have reached alone.",
        },
      ],
      weakness:
        "It fixes the swarm's inability to refine, not its habit of converging on the wrong place. A local search polishes whichever dip it is handed — so on Rastrigin the hybrid reaches the true optimum on runs where the plain swarm never does, but when it does lock onto a wrong dip it locks on harder, and its average comes out slightly worse.",
    },
    stepBudget: () => hybridStepBudget(box.current),
    create: (objective, rng) => createHybridOptimizer(objective, box.current, rng),
    restoreDefaults: () => {
      box.current = HYBRID_DEFAULTS;
    },
    fields: [
      field(
        box,
        "refineEvery",
        grouped(
          {
            label: "Refine every",
            min: 5,
            max: 100,
            step: 5,
            description: "Swarm iterations between local searches.",
            format: integer,
          },
          SCHEDULE,
        ),
      ),
      field(
        box,
        "refineSteps",
        grouped(
          {
            label: "Refinement length",
            min: 3,
            max: 60,
            step: 1,
            description:
              "Simplex iterations per local search. A simplex needs a run-up to earn the three evaluations it costs to open.",
            format: integer,
          },
          SCHEDULE,
        ),
      ),

      nested("bat", "populationSize", BAT_SPECS.populationSize, SWARM),
      nested("bat", "frequencyMax", BAT_SPECS.frequencyMax, SWARM),
      nested("bat", "initialLoudness", BAT_SPECS.initialLoudness, SWARM),
      nested("bat", "pulseRateLimit", BAT_SPECS.pulseRateLimit, SWARM),
      nested("bat", "loudnessDecay", BAT_SPECS.loudnessDecay, SWARM),
      nested("bat", "pulseGrowth", BAT_SPECS.pulseGrowth, SWARM),
      nested("bat", "localWalkScale", BAT_SPECS.localWalkScale, SWARM),
      nested("bat", "velocityLimit", BAT_SPECS.velocityLimit, SWARM),
      nested(
        "bat",
        "maxIterations",
        {
          ...BAT_SPECS.maxIterations,
          label: "Max swarm iterations",
          description:
            "The swarm's iteration budget. Refinement steps are on top of it, so the total is higher.",
        },
        SWARM,
      ),

      nested(
        "nelderMead",
        "initialSimplexSize",
        {
          ...NM_SPECS.initialSimplexSize,
          label: "Refinement triangle",
          min: 0.002,
          max: 0.1,
          step: 0.002,
          description:
            "The parameter that decides whether the hybrid is worth having. Size it to the cluster it refines, not to the domain — at 0.08 it beat the plain swarm on 1 run in 30, at 0.01 on 30 in 30.",
        },
        LOCAL,
      ),
      nested("nelderMead", "reflection", NM_SPECS.reflection, LOCAL),
      nested("nelderMead", "expansion", NM_SPECS.expansion, LOCAL),
      nested("nelderMead", "contraction", NM_SPECS.contraction, LOCAL),
      nested("nelderMead", "shrink", NM_SPECS.shrink, LOCAL),
    ],
  };
}

function beeColonyController(): AlgorithmController {
  const box = { current: BEE_COLONY_DEFAULTS };

  return {
    id: "bee-colony",
    name: "Bee Colony",
    summary:
      "A colony that works a fixed set of food sources and abandons any that stop paying. The only one here that can give up on a dead end.",
    explanation: {
      premise:
        "Karaboga's Artificial Bee Colony (2005). The colony keeps one food source per employed bee and divides the work between three roles — bees that work a source, bees that watch the dance and pick where to go, and bees that give up on a source entirely and start again somewhere random.",
      steps: [
        {
          title: "Employed bees work their own source",
          body: "Each bee probes near its source by mixing it with another source picked at random, along one axis only. It keeps the new spot only if it is better; otherwise that source counts one failed attempt.",
        },
        {
          title: "Onlookers follow the dance",
          body: "Back at the hive, every source is advertised in proportion to how good it is, and the onlookers pick by roulette. Promising regions get crowded without anyone being told to crowd them.",
        },
        {
          title: "Scouts abandon what is dead",
          body: "A source that has gone its whole patience without improving is abandoned outright, and a scout drops a replacement anywhere in the domain. On the map that bee fades as its patience runs out, then reappears somewhere else.",
        },
      ],
      weakness:
        "Because it moves one coordinate at a time, it is poor at following a narrow diagonal valley — it has to zigzag where a simplex would walk straight. On Rosenbrock it reaches the answer on 7 runs in 25 where Nelder-Mead manages 25. Everywhere rugged, the scouts make it the strongest of the four.",
    },
    stepBudget: () => box.current.maxIterations,
    create: (objective, rng) => createBeeColonyOptimizer(objective, box.current, rng),
    restoreDefaults: () => {
      box.current = BEE_COLONY_DEFAULTS;
    },
    fields: [
      field(box, "foodSources", {
        label: "Food sources",
        min: 2,
        max: 60,
        step: 1,
        description:
          "How many places the colony works at once. There is one employed bee and one onlooker per source, so each one costs two evaluations per cycle.",
        format: integer,
      }),
      field(box, "limit", {
        label: "Patience",
        min: 2,
        max: 200,
        step: 2,
        description:
          "Failed attempts a source survives before a scout abandons it. Low means restless and exploratory; high means the colony keeps grinding at a dead source. Karaboga's rule of thumb is sources × dimensions, which is 40 here.",
        format: integer,
      }),
      field(box, "maxIterations", {
        label: "Max cycles",
        min: 25,
        max: 1000,
        step: 25,
        description:
          "The cycle budget. One cycle is all three phases: every employed bee, every onlooker, and at most one scout.",
        format: integer,
      }),
      toleranceField(box),
    ],
  };
}

export function createAlgorithms(): readonly AlgorithmController[] {
  return [batController(), beeColonyController(), nelderMeadController(), hybridController()];
}
