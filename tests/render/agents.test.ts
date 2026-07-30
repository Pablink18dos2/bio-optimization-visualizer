import { describe, expect, it } from "vitest";

import { BAT_DEFAULTS, createBatOptimizer } from "../../src/core/bat";
import { RASTRIGIN } from "../../src/core/functions";
import { HYBRID_DEFAULTS, createHybridOptimizer } from "../../src/core/hybrid";
import { NELDER_MEAD_DEFAULTS, createNelderMeadOptimizer } from "../../src/core/nelder-mead";
import { createObjective } from "../../src/core/objective";
import { createRng } from "../../src/core/rng";
import type { Optimizer } from "../../src/core/types";
import { accentFor, focusForPhase } from "../../src/render/agents";

/** Every phase id the three algorithms actually emit over a long run. */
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

  it("covers all three algorithms and more than one phase each", () => {
    // Guards the test above from passing because a run emitted nothing interesting.
    const found = emittedPhaseIds();
    expect([...found.keys()]).toEqual(["bat", "nelder-mead", "hybrid"]);
    for (const [algorithm, ids] of found) {
      expect(ids.length, `${algorithm} emitted only ${ids.join(", ")}`).toBeGreaterThan(1);
    }
  });

  it("points a simplex phase at the simplex and a swarm phase at the swarm", () => {
    expect(focusForPhase("nm-reflection")).toBe("simplex");
    expect(focusForPhase("nm-shrink")).toBe("simplex");
    expect(focusForPhase("bat-sweep")).toBe("swarm");
    expect(focusForPhase("bat-stall")).toBe("swarm");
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

describe("accentFor", () => {
  it("gives Nelder-Mead the simplex colour and the others the swarm colour", () => {
    expect(accentFor("nelder-mead")).not.toBe(accentFor("bat"));
    expect(accentFor("hybrid")).toBe(accentFor("bat"));
  });

  it("never returns blue, which belongs to the landscape", () => {
    for (const id of ["bat", "nelder-mead", "hybrid"] as const) {
      const [, r, g, b] = /#(\w{2})(\w{2})(\w{2})/.exec(accentFor(id)) ?? [];
      expect(r && g && b).toBeTruthy();
      if (r && g && b) {
        expect(parseInt(b, 16)).toBeLessThan(Math.max(parseInt(r, 16), parseInt(g, 16)));
      }
    }
  });
});
