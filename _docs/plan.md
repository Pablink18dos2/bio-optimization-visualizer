# Bio-Inspired Optimization Visualizer — Plan

> Spec produced in Phase 0 (see `START-HERE.md`). This is the source of truth for scope.
> UI language is English; this document follows.

## What this is

A browser-based teaching tool that animates optimization algorithms searching for the minimum
of a 2D benchmark function. It shows three optimizers side by side in *concept* but one at a
time on screen: the **Bat Algorithm** (bio-inspired, population-based, global explorer),
**Nelder-Mead** (deterministic simplex, local refiner) and a **memetic hybrid** where
Nelder-Mead periodically polishes the best bat.

The function is drawn top-down as a heatmap with contour lines; the agents move on top of it.
The user controls the run (play / pause / step), edits the algorithm's parameters, fixes the
random seed for reproducible comparisons, watches a live convergence chart, and reads a
narrator panel that names the phase the algorithm is currently executing.

The point of the tool is the contrast: exploration without refinement stalls near the optimum,
refinement without exploration falls into the nearest hole, and the hybrid does both.

## Users

- **Curious visitor** — has heard "swarm intelligence" and wants to see what it means. Picks a
  preset, presses play, reads the narrator. Never touches a parameter.
- **Student / engineer who knows the algorithms** — wants to see the effect of loudness decay,
  population size or the reflection coefficient. Edits parameters, fixes the seed, re-runs and
  compares the convergence curve and the evaluation count.
- **Author (portfolio use)** — wants a single screen that demonstrates why hybridising a global
  metaheuristic with a local search works.

Nobody logs in. Nobody saves anything. There are no roles in the software sense.

## The main flow

1. The page loads with a default run ready and paused: Bat Algorithm on Rastrigin, iteration 0,
   swarm scattered over the contour map.
2. The user picks a **function** from the catalogue (Sphere, Rosenbrock, Rastrigin, Ackley,
   Himmelblau). The map redraws; the known global optimum is marked.
3. The user picks an **algorithm**: Bat, Nelder-Mead, or Hybrid. The parameter panel swaps to
   that algorithm's parameters.
4. Optionally the user edits parameters and/or the seed. Any edit resets the run to iteration 0.
5. **Play.** Agents animate over the map, the convergence chart fills in, the narrator names the
   current phase and the matching element on the canvas is highlighted.
6. **Pause / Step** to advance one iteration at a time and read exactly what happened.
7. The run ends on max iterations or on the convergence tolerance, and a summary appears:
   iterations used, best value found, best position, function evaluations spent, and the gap to
   the known optimum.
8. **Reset** replays the identical run (same seed). **New seed** rolls a different one.

## Features (MVP)

### Landscape

- Top-down render: colour heatmap + contour lines, one fixed colour scale per function.
- Known global optimum (or optima) marked on the map.
- Each function ships with its domain, its optimum, and a one-line note on why it is hard.

Catalogue:

| Function | Domain | Optimum | Why it is interesting |
|---|---|---|---|
| Sphere | [-5.12, 5.12]² | (0,0) = 0 | Convex and unimodal — the sanity check. Everything solves it. |
| Rosenbrock | [-2.048, 2.048]² | (1,1) = 0 | Curved narrow valley: easy to enter, hard to follow. |
| Rastrigin | [-5.12, 5.12]² | (0,0) = 0 | Regular grid of local minima — punishes pure local search. |
| Ackley | [-5, 5]² | (0,0) = 0 | Rings of local minima on a gently sloping bowl, hole at the centre. Walking *away* from the optimum can improve your value. |
| Himmelblau | [-5, 5]² | four minima = 0 | Four equally good optima — shows the swarm splitting or collapsing onto one. |

### Bat Algorithm

Agents drawn as points, best-so-far highlighted, optional velocity vectors.
Exposed parameters: population size, frequency range `[f_min, f_max]`, initial loudness `A₀`,
initial pulse rate `r₀`, loudness decay `α`, pulse increase rate `γ`, max iterations.
Per-iteration phases the narrator can name: frequency assignment → velocity and position update
→ local random walk around the best (when `rand > rᵢ`) → acceptance test (`rand < Aᵢ` and
improvement) → loudness/pulse update.

### Nelder-Mead

The simplex in 2D is a triangle: three vertices, animated through the standard operations.
Exposed parameters: initial simplex size, reflection `α`, expansion `γ`, contraction `ρ`,
shrink `σ`, tolerance, max iterations.
Each step names the operation actually taken: reflection, expansion, outside contraction,
inside contraction or shrink — and the triangle visibly performs it.

### Hybrid (memetic, by interval)

The Bat Algorithm runs normally. Every `N` iterations, the best bat is refined with `k`
Nelder-Mead steps: a triangle appears around the leader, tightens, and the improved point is
written back into the swarm as that bat's new position. Both the interval `N` and the local
budget `k` are exposed.
Nelder-Mead evaluations count against the same function-evaluation counter as the bats, so the
comparison against plain Bat is honest.

### Controls and instrumentation

- Transport: play, pause, step one iteration, reset. Speed slider.
- Seed: displayed, editable, with a "new seed" button. Same seed + same parameters + same
  function ⇒ byte-identical run.
- Parameter panel: per algorithm, every parameter with label, default, valid range and a
  one-line explanation of what it does.
- Convergence chart: best-so-far value vs iteration, live, with a log-scale toggle.
- Function-evaluation counter — the fair comparison metric, since one Bat iteration costs
  `n` evaluations and one Nelder-Mead iteration costs one or two.
- Narrator panel: the current phase by name plus one sentence of explanation, with the
  corresponding element highlighted on the canvas.

## Non-goals

Deliberately **not** built. This section is what stops the project from growing sideways.

- **No user-defined functions.** Closed catalogue only; an expression parser is a feature of its own.
- **No dimensions above 2.** Everything runs in 2D, which is the only thing that can be drawn.
- **No saving, sharing or history.** No accounts, no shareable URLs, no run log. Every reload starts clean.
- **No exports.** No PNG, no GIF, no CSV. Screenshot if you need an image.
- **No combinatorial problems** (TSP, knapsack) in the MVP — Nelder-Mead has no meaning on them.
- **No side-by-side comparison view.** One algorithm on screen at a time.
- **No 3D surface renderer.**
- **No backend, no database, no auth** in the MVP.
- **Not mobile-first.** Desktop-first layout; it should not break on a tablet, but phone is not a target.

## Acceptance criteria (MVP)

- [ ] The user can select any of the 5 functions and sees its heatmap, contour lines and marked optimum.
- [ ] The user can select Bat, Nelder-Mead or Hybrid, and the parameter panel swaps accordingly.
- [ ] Pressing play animates the agents over the map and fills the convergence chart live.
- [ ] Pause stops the animation; step advances exactly one iteration; reset returns to iteration 0.
- [ ] Two runs with the same seed, function, algorithm and parameters produce identical trajectories.
- [ ] Changing any parameter, the function or the algorithm resets the run to iteration 0.
- [ ] For Nelder-Mead, the operation named by the narrator matches the movement the triangle performs.
- [ ] For the Hybrid, an NM refinement visibly triggers every `N` iterations and the refined point re-enters the swarm.
- [ ] Every parameter in the panel has a label, a default value, an enforced range and a one-line description.
- [ ] A run terminates on max iterations or on tolerance, and shows iterations, best value, best position, function evaluations and gap to the known optimum.
- [ ] The evaluation counter includes the Nelder-Mead evaluations spent inside the Hybrid.
- [ ] After the initial load the page makes no network requests.

## Tech stack

**Decided in Phase 1** (`START-HERE.md`), not here. Constraints it must satisfy:

- Frontend-only, deployable as a static site.
- The algorithms live in a pure module: no DOM, no canvas, no timers. They take a seeded RNG and
  a function, and emit the state of each iteration. This is what makes them testable, and what
  makes the v2 backend possible without a rewrite.
- The renderer consumes those iteration states and knows nothing about how they were produced.
- The RNG is seeded and deterministic — not `Math.random()`.

- **Decision:** **Vite + TypeScript, no UI framework. Canvas 2D for every visual. Vitest for
  tests. Static deploy on Vercel.** Runtime dependencies: none.

- **Why:**
  - *No framework.* This app has one screen and a handful of controls. React would spend its
    budget re-rendering a UI that barely changes, while the part that actually changes 60 times
    a second — the canvas — sits outside React anyway. A framework here is ceremony without payoff.
  - *Vite.* Dev server with hot reload, one build command, static output. Zero config for this shape
    of project.
  - *TypeScript, used plainly.* Interfaces for the iteration state and the algorithm contract,
    and nothing clever beyond that. This is the one place where types earn their keep: the
    renderer must not be able to read a field the algorithm never produced. It reads like JS.
  - *Canvas 2D, hand-rolled.* The heatmap is per-pixel `ImageData`, the contours are marching
    squares, the convergence chart is axes plus a polyline. All three are a few dozen lines and
    a charting library would not draw the heatmap anyway. Keeps the dependency count at zero.
  - *Vitest.* Same config as Vite, no extra setup. The algorithms are pure functions, so they
    test without a DOM.
  - *Reviewable.* Plain TypeScript over canvas is the closest thing to "read the code and see
    what it does" — which is the job now.

- **Rejected:**
  - **React / Svelte** — a component tree for one screen whose live part is a canvas. Adds a
    build layer and a mental layer to review, buys nothing.
  - **p5.js** — pleasant for sketching, but its global state and its own animation loop fight the
    "algorithms are pure and steppable" constraint, and it drags in a dependency to draw
    rectangles.
  - **D3 / Chart.js for the convergence chart** — a dependency for one line chart, in a project
    that already has to hand-draw the landscape.
  - **Python backend computing the iterations (FastAPI/Flask)** — one network round trip per
    iteration would make stepping and the speed slider feel awful, and it contradicts the
    frontend-only MVP. Kept as the v2 path for *saving* runs, not for computing them.
  - **Plain JS with no build step** — tempting for "simple", but no test runner, no module
    resolution, and nothing stopping the renderer and the algorithms from growing into each other.

### Architecture

Three layers, one direction of dependency: `core` knows nothing about `render`, `render` knows
nothing about `ui`. Nothing points back up.

```text
src/
  core/         pure, no DOM, no canvas, no timers, no Math.random
    rng.ts            seeded PRNG (mulberry32)
    functions.ts      the 5 benchmark functions + domain + known optima
    types.ts          Optimizer contract and the per-iteration state shape
    bat.ts            Bat Algorithm as a step generator
    nelder-mead.ts    simplex as a step generator
    hybrid.ts         composes bat.ts + nelder-mead.ts, adds nothing new
  render/       draws a state onto a canvas; never advances a run
    landscape.ts      heatmap + contours (marching squares)
    agents.ts         bats, simplex triangle, best-so-far marker
    chart.ts          convergence chart
  ui/           controls, parameter panel, narrator, the animation loop
main.ts         wires the three together
tests/          Vitest, mirrors src/core
```

The optimizers are **step generators**: `step()` advances exactly one iteration and returns the
new state. The animation loop calls `step()` on a timer; the Step button calls it once. Same code
path, so pause/step/play cannot drift apart — and a test can call `step()` a thousand times with
no browser involved.

## v2 and beyond

Not now, but the MVP should not make these impossible:

- Backend + database to save, name and share runs (the natural first backend feature).
- Side-by-side comparison of the three algorithms on the same seed.
- Combinatorial problems (TSP, knapsack) with ACO / genetic algorithms and 2-opt as the local refiner.
- More swarm algorithms: PSO, firefly, grey wolf — they share the Bat Algorithm's structure.
- n-dimensional runs with a convergence-only view.

## What the Bat Algorithm actually does (measured, task 4)

Worth writing down, because it is the evidence the hybrid rests on and it was not what the
literature's summary led us to expect. Measured over 25 seeds and 200 iterations per function.

- **The swarm collapses fast and then stops.** Spread falls from 35% of the domain span to under
  2% within roughly 25 iterations, and after that the run is essentially static: mean per-bat
  movement is **0.01–0.03% of the span per iteration**, which on a 600px canvas is a fifth of a
  pixel. Acceptance settles at under 2% of the population per iteration.
- **This is structural, not a tuning failure.** A parameter sweep over walk scale, pulse rate
  limit, loudness decay and population size moved the final values around but never the
  stagnation: every configuration tried landed in the same 0.01–0.03% band. The cause is a closed
  loop in the algorithm as specified — the local walk is scaled by loudness, loudness only decays
  when a move is accepted, and nothing is accepted because the walk is coarser than the cluster
  it is probing.
- **On Rastrigin it barely beats random search** on an equal evaluation budget (18 of 25 seeds).
  On Sphere, Rosenbrock, Ackley and Himmelblau it wins 24–25 of 25.
- The stall is therefore reported as its own narrator phase (`bat-stall`) rather than dressed up
  as a sweep with a zero in it. It is the hook for the hybrid: the swarm finds the right basin
  and then cannot get to the bottom of it.

## What Nelder-Mead actually does (measured, task 6)

The other half of the argument, and the contrast is sharper than expected.

- **On Rastrigin it is 50× cheaper and 18× worse.** From the same seed and the same landscape:
  the Bat Algorithm spent 6275 evaluations to reach 1.0002; Nelder-Mead spent 123 to reach
  17.909, then stopped because its triangle had squeezed onto a point. Neither found the optimum,
  and they failed in opposite directions.
- **On the easy functions it is untouchable.** Sphere in ~26 iterations and 52 evaluations,
  Rosenbrock's valley in ~54 and 101 — the valley the swarm never got to the bottom of.
- **The initial simplex size decides whether the method is local at all.** Rastrigin's minima sit
  one unit apart. A starting triangle of 0.82 units settles into the dimple it started in; one of
  1.02 units steps over the ridge and wanders. That is not the method exploring — it is the
  triangle outgrowing the feature it is sitting on. The default is 0.08 of the span (0.82 units),
  the largest size that is still honestly local, and 48px on a 600px canvas.
- **`simplex-collapsed` was added as a termination reason.** A collapsed triangle has neither
  reached the tolerance nor spent its budget, and letting it spin silently for 200 more iterations
  would hide the exact moment the method admits defeat.
- Across 40 random starts on Rastrigin it reaches the global optimum 1–2 times; on Himmelblau it
  finds whichever of the four minima it started nearest. The start decides the answer.

## Open questions

- Whether the hybrid's Nelder-Mead refinement should also update the bat's velocity, or only its
  position.
- ~~Tech stack~~ — decided in Phase 1, above.
- ~~Bat Algorithm defaults~~ — decided by the sweep above. Literature values kept for `α`, `γ`,
  the frequency range and the loudness, with `localWalkScale` set to 0.04, which was better than
  0.08 on all five functions (Ackley 1.9e-2 vs 1.5e-1, Himmelblau 1.8e-3 vs 1.1e-2). Two
  parameters exist that Yang's paper does not have — `localWalkScale` and `velocityLimit` — both
  expressed as fractions of the domain span so that a parameter means the same thing whichever
  function is loaded. The reasons are in the header comment of `src/core/bat.ts`.
