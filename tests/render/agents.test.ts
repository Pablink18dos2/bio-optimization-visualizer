import { describe, expect, it } from "vitest";

import { BAT_DEFAULTS, createBatOptimizer } from "../../src/core/bat";
import { BEE_COLONY_DEFAULTS, createBeeColonyOptimizer } from "../../src/core/bee-colony";
import { RASTRIGIN } from "../../src/core/functions";
import { HYBRID_DEFAULTS, createHybridOptimizer } from "../../src/core/hybrid";
import { NELDER_MEAD_DEFAULTS, createNelderMeadOptimizer } from "../../src/core/nelder-mead";
import { createObjective } from "../../src/core/objective";
import { createRng } from "../../src/core/rng";
import type { Optimizer } from "../../src/core/types";
import { accentFor, focusForPhase, glyphFor, headingOf } from "../../src/render/agents";

/** Every phase id each algorithm actually emits over a long run. */
function emittedPhaseIds(): Map<string, string[]> {
  const runs: Array<[string, () => Optimizer]> = [
    [
      "bat",
      () =>
        createBatOptimizer(
          createObjective(RASTRIGIN),
          { ...BAT_DEFAULTS, maxIterations: 300 },
          createRng(7),
        ),
    ],
    [
      "nelder-mead",
      () =>
        createNelderMeadOptimizer(
          createObjective(RASTRIGIN),
          { ...NELDER_MEAD_DEFAULTS, maxIterations: 300 },
          createRng(7),
        ),
    ],
    [
      "hybrid",
      () =>
        createHybridOptimizer(
          createObjective(RASTRIGIN),
          { ...HYBRID_DEFAULTS, bat: { ...HYBRID_DEFAULTS.bat, maxIterations: 300 } },
          createRng(7),
        ),
    ],
    [
      "bee-colony",
      () =>
        createBeeColonyOptimizer(
          createObjective(RASTRIGIN),
          { ...BEE_COLONY_DEFAULTS, maxIterations: 300, limit: 8, tolerance: -1 },
          createRng(7),
        ),
    ],
  ];

  const found = new Map<string, string[]>();
  for (const [name, make] of runs) {
    const optimizer = make();
    const ids = new Set<string>([optimizer.state.phase.id]);
    for (let i = 0; i < 800 && !optimizer.state.done; i += 1) {
      ids.add(optimizer.step().phase.id);
    }
    found.set(name, [...ids].sort());
  }
  return found;
}

describe("focusForPhase", () => {
  it("has a highlight for every phase the algorithms actually emit", () => {
    // The failure this catches: someone adds a phase, forgets the mapping, and the ring on the
    // canvas silently stops appearing for it. Nothing else would notice.
    const unmapped: string[] = [];
    for (const [algorithm, ids] of emittedPhaseIds()) {
      for (const id of ids) {
        if (focusForPhase(id) === "none") {
          unmapped.push(`${algorithm}: ${id}`);
        }
      }
    }
    expect(unmapped).toEqual([]);
  });

  it("covers every algorithm and more than one phase each", () => {
    // Guards the test above from passing because a run emitted nothing interesting.
    const found = emittedPhaseIds();
    expect([...found.keys()]).toEqual(["bat", "nelder-mead", "hybrid", "bee-colony"]);
    for (const [algorithm, ids] of found) {
      expect(ids.length, `${algorithm} emitted only ${ids.join(", ")}`).toBeGreaterThan(1);
    }
  });

  it("points a simplex phase at the simplex and a population phase at the population", () => {
    expect(focusForPhase("nm-reflection")).toBe("simplex");
    expect(focusForPhase("nm-shrink")).toBe("simplex");
    expect(focusForPhase("bat-sweep")).toBe("swarm");
    expect(focusForPhase("bat-stall")).toBe("swarm");
    expect(focusForPhase("bee-cycle")).toBe("swarm");
    expect(focusForPhase("bee-scout")).toBe("swarm");
  });

  it("points the hybrid's own phases at the bat being refined", () => {
    expect(focusForPhase("hybrid-refine-open")).toBe("best");
    expect(focusForPhase("hybrid-adopted")).toBe("best");
    expect(focusForPhase("hybrid-rejected")).toBe("best");
  });

  it("returns none for an id it has never heard of, rather than guessing", () => {
    expect(focusForPhase("simulated-annealing-cooling")).toBe("none");
  });
});

describe("headingOf", () => {
  /**
   * Where the nose ends up after rotating a nose-up glyph by `heading`, in screen pixels.
   * Screen y points down, so a bat flying up the screen must end with a negative y component.
   */
  const nose = (heading: number) => ({
    x: Math.sin(heading),
    y: -Math.cos(heading),
  });

  it("points a bat where its velocity is taking it", () => {
    // The bug this catches is a sign error that flies every bat backwards — which looks
    // perfectly plausible in a still screenshot and obviously wrong in motion.
    const cases: Array<[string, number, number, { x: number; y: number }]> = [
      ["north (world +y)", 0, 1, { x: 0, y: -1 }],
      ["south (world -y)", 0, -1, { x: 0, y: 1 }],
      ["east", 1, 0, { x: 1, y: 0 }],
      ["west", -1, 0, { x: -1, y: 0 }],
    ];

    for (const [label, vx, vy, expected] of cases) {
      const heading = headingOf(vx, vy);
      expect(heading, label).not.toBeNull();
      if (heading !== null) {
        const tip = nose(heading);
        expect(tip.x, `${label} x`).toBeCloseTo(expected.x, 10);
        expect(tip.y, `${label} y`).toBeCloseTo(expected.y, 10);
      }
    }
  });

  it("handles the diagonals without flipping an axis", () => {
    const heading = headingOf(1, 1);
    expect(heading).not.toBeNull();
    if (heading !== null) {
      const tip = nose(heading);
      // Up and to the right on screen: positive x, negative y.
      expect(tip.x).toBeGreaterThan(0);
      expect(tip.y).toBeLessThan(0);
    }
  });

  it("ignores speed and reports only direction", () => {
    expect(headingOf(3, 4)).toBeCloseTo(headingOf(0.003, 0.004) ?? Number.NaN, 12);
  });

  it("leaves a bat at rest nose-up instead of snapping to an arbitrary angle", () => {
    // atan2(0, 0) is 0, which would point every stationary bat east for no reason.
    expect(headingOf(0, 0)).toBeNull();
  });
});

describe("accentFor and glyphFor", () => {
  it("gives every kind of search its own colour, and the hybrid the swarm's", () => {
    expect(accentFor("nelder-mead")).not.toBe(accentFor("bat"));
    expect(accentFor("bee-colony")).not.toBe(accentFor("bat"));
    expect(accentFor("bee-colony")).not.toBe(accentFor("nelder-mead"));
    // The hybrid *is* the swarm, with a local search attached.
    expect(accentFor("hybrid")).toBe(accentFor("bat"));
  });

  it("keeps the agent colours far enough apart to tell them apart", () => {
    // The two that a viewer could confuse are the bats and the bees, since one replaces the
    // other when the algorithm changes and they are both warm. Measured in plain RGB distance,
    // which is a crude stand-in for the validator that actually gated the choice — this is here
    // to catch someone nudging a hex, not to redo the colour science.
    const rgb = (hex: string): [number, number, number] => {
      const m = /#(\w{2})(\w{2})(\w{2})/.exec(hex);
      return m
        ? [parseInt(m[1] ?? "0", 16), parseInt(m[2] ?? "0", 16), parseInt(m[3] ?? "0", 16)]
        : [0, 0, 0];
    };
    const [r1, g1, b1] = rgb(accentFor("bat"));
    const [r2, g2, b2] = rgb(accentFor("bee-colony"));
    expect(Math.hypot(r1 - r2, g1 - g2, b1 - b2)).toBeGreaterThan(80);
  });

  it("draws each population as its own creature, and Nelder-Mead as neither", () => {
    expect(glyphFor("bat")).toBe("bat");
    expect(glyphFor("hybrid")).toBe("bat");
    expect(glyphFor("bee-colony")).toBe("bee");
    expect(glyphFor("nelder-mead")).toBeNull();
  });

  it("never returns blue, which belongs to the landscape", () => {
    for (const id of ["bat", "nelder-mead", "hybrid", "bee-colony"] as const) {
      const [, r, g, b] = /#(\w{2})(\w{2})(\w{2})/.exec(accentFor(id)) ?? [];
      expect(r && g && b).toBeTruthy();
      if (r && g && b) {
        expect(parseInt(b, 16)).toBeLessThan(Math.max(parseInt(r, 16), parseInt(g, 16)));
      }
    }
  });
});
