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

export interface AlgorithmController {
  readonly id: OptimizerId;
  readonly name: string;
  /** One line for the panel: what this one is good at and what it is not. */
  readonly summary: string;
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

export function createAlgorithms(): readonly AlgorithmController[] {
  return [batController(), nelderMeadController(), hybridController()];
}
