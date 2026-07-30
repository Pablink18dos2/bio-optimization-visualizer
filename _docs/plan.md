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
| Ackley | [-5, 5]² | (0,0) = 0 | Near-flat outer plateau with a deep narrow hole in the middle. |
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

- **Decision:** _TBD (Phase 1)_
- **Why:** _TBD_
- **Rejected:** _TBD_

## v2 and beyond

Not now, but the MVP should not make these impossible:

- Backend + database to save, name and share runs (the natural first backend feature).
- Side-by-side comparison of the three algorithms on the same seed.
- Combinatorial problems (TSP, knapsack) with ACO / genetic algorithms and 2-opt as the local refiner.
- More swarm algorithms: PSO, firefly, grey wolf — they share the Bat Algorithm's structure.
- n-dimensional runs with a convergence-only view.

## Open questions

- Tech stack — Phase 1.
- Default parameter values for the Bat Algorithm: literature defaults (`α = γ = 0.9`) or values
  tuned to look good on Rastrigin at a demo-friendly speed.
- Whether the hybrid's Nelder-Mead refinement should also update the bat's velocity, or only its
  position.
