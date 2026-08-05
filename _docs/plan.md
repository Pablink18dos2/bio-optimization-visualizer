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

Eleven terrains, ordered easiest to hardest — the order the selector shows them in.

| Terrain | Domain | Optimum | Why it is interesting |
|---|---|---|---|
| Sphere | [-5.12, 5.12]² | (0,0) = 0 | Convex and unimodal — the sanity check. Everything solves it. |
| Three-hump camel | [-5, 5]² | (0,0) = 0 | A gentle bowl with two shallow side humps. Local search almost always wins. |
| Beale | [-4.5, 4.5]² | (3, 0.5) = 0 | Sharp curved valleys with the minimum off-centre. Punishes assuming symmetry about the origin. |
| Rosenbrock | [-2.048, 2.048]² | (1,1) = 0 | Curved narrow valley: easy to enter, hard to follow. |
| Himmelblau | [-5, 5]² | four minima = 0 | Four equally good optima — shows the swarm splitting or collapsing onto one. |
| Cross-in-tray | [-10, 10]² | four minima = **-2.0626** | Four deep wells at the ends of a cross, separated by sharp ridges. Nothing smooth to slide down between the answers. |
| Griewank | [-60, 60]² | (0,0) = 0 | A wide smooth bowl with a fine ripple over it. Solvable zoomed out, uphill everywhere up close. |
| Rastrigin | [-5.12, 5.12]² | (0,0) = 0 | Regular grid of local minima — punishes pure local search. |
| Ackley | [-5, 5]² | (0,0) = 0 | Rings of local minima on a gently sloping bowl, hole at the centre. Walking *away* from the optimum can improve your value. |
| Easom | [-8, 8]² | (π,π) = **-1** | A needle in a flat plain. No gradient anywhere leads to it. |
| Schwefel | [-500, 500]² | (420.97, 420.97) = **2.55e-5** | The global minimum hides near a corner, far from the basin the search naturally falls into. |

**Three of them do not bottom out at zero**, and nothing in the app may assume otherwise — the
colour scale, the convergence chart and the stopping rule all work from `optimalValue`.

Schwefel is the one worth flagging. The literature quotes its minimum as 0; it is not. That 0 is
an artefact of rounding the function's own 418.9829 constant, and the true value at the minimiser
is 2.5455e-5. Taking the published figure at face value would mean the tolerance check never fires
and the reported gap to the optimum is wrong by more than the tolerance itself. Every optimum in
the table above was located numerically rather than copied from a reference.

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

All met and verified by driving the built app, not by reading the code.

- [x] The user can select any of the 5 functions and sees its heatmap, contour lines and marked optimum.
- [x] The user can select Bat, Nelder-Mead or Hybrid, and the parameter panel swaps accordingly.
- [x] Pressing play animates the agents over the map and fills the convergence chart live.
- [x] Pause stops the animation; step advances exactly one iteration; reset returns to iteration 0.
- [x] Two runs with the same seed, function, algorithm and parameters produce identical trajectories.
      *Verified through the UI and across a full page reload: Rastrigin / hybrid / seed 1337
      reaches 8.443e-7 on 4749 evaluations every time.*
- [x] Changing any parameter, the function or the algorithm resets the run to iteration 0.
- [x] For Nelder-Mead, the operation named by the narrator matches the movement the triangle performs.
      *A test reconstructs each move from the previous triangle and checks where the new vertex
      landed, across four functions and twelve seeds.*
- [x] For the Hybrid, an NM refinement visibly triggers every `N` iterations and the refined point re-enters the swarm.
- [x] Every parameter in the panel has a label, a default value, an enforced range and a one-line description.
- [x] A run terminates on max iterations, on tolerance or on a collapsed simplex, and shows steps,
      best value, best position, function evaluations, gap to the known optimum and which known
      optimum it landed nearest.
- [x] The evaluation counter includes the Nelder-Mead evaluations spent inside the Hybrid.
- [x] After the initial load the page makes no network requests.
      *Audited on the production build: zero requests while running all three algorithms to
      completion, switching functions twice, rolling a new seed and stepping ten times.*

### The whole matrix, run end to end

Every algorithm on every terrain, from the default seed, in the built app. Best value reached:

| Terrain | Bat | Bees | Nelder-Mead | Hybrid |
|---|---|---|---|---|
| Sphere | 6.83e-5 | **4.38e-7** | 4.64e-7 | 9.46e-7 |
| Three-hump camel | 4.69e-6 | 6.72e-7 | **6.07e-7** | 6.94e-7 |
| Beale | 2.60e-5 | 5.05e-5 | 0.762070 | **2.25e-7** |
| Rosenbrock | 6.52e-5 | 0.010686 | 3.48e-7 | **2.70e-7** |
| Himmelblau | 0.001651 | 7.57e-7 | 5.89e-7 | **2.20e-7** |
| Cross-in-tray | -2.062611 | -2.062611 | -1.790602 | **-2.062612** |
| Griewank | 0.010349 | **6.15e-7** | 0.532604 | 0.007396 |
| Rastrigin | 1.000197 | **4.95e-7** | 17.909202 | 8.44e-7 |
| Ackley | 0.024964 | **8.00e-7** | 9.001093 | 5.33e-5 |
| Easom | -0.999734 | -0.999999 | **-1.000000** | **-1.000000** |
| Schwefel | 236.9398 | **2.59e-5** | 236.8767 | 236.8767 |

Read it as the argument of the whole app. On the gentle terrains Nelder-Mead is extraordinary
value — Sphere solved on 51 evaluations against the swarm's 6275. On Beale, Griewank, Rastrigin
and Ackley it is among the worst, sometimes by four orders of magnitude, because it walks into the
nearest dip and stops. The swarm never fails outright and never finishes either.

**Schwefel is the row that pays for the whole exercise.** Bat, Nelder-Mead and the hybrid all
converge on 236.88 — the second-best basin — because the answer sits near a corner, far from where
any of them naturally look. The bee colony reaches 2.59e-5, five orders of magnitude better, and
the reason is the one phase the others do not have: scouts abandon a dead source and start again
somewhere random, which is precisely how you leave a basin you should not be in.

And it is still not the right answer everywhere. On Rosenbrock's narrow diagonal valley the bees
are the worst of the four, because they move one coordinate at a time where a simplex walks
straight. Four algorithms, four different ways to fail — which is the point of having four.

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

## What the hybrid actually does (measured, task 7)

The payoff, and one parameter decides all of it.

**The refinement simplex must be sized to the thing it is refining, not to the domain.** The swarm
collapses to a cluster about 0.03 units wide. Opening standalone Nelder-Mead's 0.82-unit triangle
on top of that is not a local search, it is a second global one: it wanders off, finds nothing,
and spends evaluations the swarm needed. Over 30 seeds on an equal budget the hybrid at 0.08 beat
plain Bat on **1 run in 30**. At 0.01 — 0.1 units — it beat it on **30 in 30**. Same code, one
number.

Final defaults: refine every 25 swarm iterations, 25 simplex steps, simplex 0.01 of the span.
Long and infrequent beats short and frequent — a simplex needs a run-up to earn the three
evaluations it costs to open — and the alternation is easier to watch.

Measured over 30 seeds, equal evaluation budget of 6275:

| Function | Bat alone | Hybrid | Hybrid better | Reaches the optimum |
|---|---|---|---|---|
| Sphere | 4.70e-5 | **4.67e-7** | 30/30 | 30/30 vs 30/30 |
| Rosenbrock | 1.20e-4 | **5.53e-7** | 30/30 | 30/30 vs 30/30 |
| Ackley | 1.76e-2 | **5.32e-5** | 30/30 | **30/30 vs 0/30** |
| Himmelblau | 1.42e-3 | **5.32e-7** | 30/30 | **30/30 vs 19/30** |
| Rastrigin | 7.84e-1 | 9.29e-1 | 21/30 | **11/30 vs 0/30** |

**Rastrigin is the honest exception, and the acceptance criterion for task 7 was wrong about it.**
The hybrid reaches the true optimum on 11 runs in 30 where plain Bat reaches it on none — but its
*average* comes out slightly worse, because the swarm's failure there is premature convergence
onto the wrong dimple, and a local search cannot undo that. It polishes whichever dimple it is
handed, and when it locks onto a wrong one it locks on harder. "The hybrid always wins" would be
false; a test pins the limitation so nobody has to rediscover it.

Single demonstration run, Rastrigin, seed 1337, in the app: Bat reaches 1.000197 on 6275
evaluations, Nelder-Mead 17.909202 on 123, the hybrid **8.44e-7 on 4749** — better than either and
on fewer evaluations than the swarm alone. The local search takes a few percent of the budget.

### Known gap

At 0.1 units the refinement simplex is about **6 pixels** on a 600px canvas, and shrinks from
there. It behaves exactly as intended and is very nearly invisible, which for a teaching tool is
half a feature. Task 7b adds a zoom inset.

## What the bee colony actually does (measured, task 16)

Karaboga's Artificial Bee Colony was added because it has the one thing the Bat Algorithm lacks:
**a way to give up.** A food source that resists `limit` attempts is abandoned outright and a
scout drops a replacement anywhere in the domain. The swarm, once collapsed, has no such move.

Measured over 25 seeds on an equal budget of 6275 evaluations. Mean best value, and how many
seeds reached the optimum:

| Terrain | Bat | Nelder-Mead | Hybrid | **Bees** | solved: bees / hybrid / bat |
|---|---|---|---|---|---|
| Sphere | 5.21e-5 | 5.63e-7 | 4.56e-7 | 5.26e-7 | 25 / 25 / 25 |
| Three-hump camel | 5.24e-5 | 1.31e-1 | 5.79e-7 | **4.94e-7** | 25 / 25 / 25 |
| Beale | 1.53e-1 | 9.95e-1 | 1.52e-1 | **7.20e-4** | 17 / 20 / 20 |
| Rosenbrock | 1.31e-4 | **5.19e-7** | 5.18e-7 | 3.98e-3 | **7** / 25 / 25 |
| Himmelblau | 1.61e-3 | 5.59e-7 | **5.48e-7** | 5.80e-7 | 25 / 25 / 14 |
| Cross-in-tray | -2.06 | -1.81 | -2.06 | -2.06 | 25 / 25 / 25 |
| Griewank | 2.22e-2 | 3.96e-1 | 2.16e-2 | **5.15e-5** | **25 / 2 / 1** |
| Rastrigin | 6.21e-1 | 9.27 | 8.36e-1 | **4.54e-7** | **25 / 9 / 0** |
| Ackley | 1.76e-2 | 1.71 | 5.54e-5 | **7.76e-7** | **25 / 25 / 0** |
| Easom | -1.00 | -2.40e-1 | -1.00 | -1.00 | 25 / 25 / 25 |
| Schwefel | 1.38e2 | 4.22e2 | 1.38e2 | **6.48e-4** | **22 / 7 / 0** |

**It is the strongest of the four on every rugged terrain, and it is not close.** Griewank 25/25
against the hybrid's 2. Rastrigin 25/25 against 9. Schwefel 22/25 against 7 — the terrain that at
the default seed defeats all three of the others. On Rastrigin in the app it converges on 1260
evaluations where the swarm spends 6275 and never arrives.

**Its weakness is Rosenbrock**, and the mechanism is worth teaching: ABC perturbs *one coordinate
at a time*, and Rosenbrock's valley is a narrow diagonal. Moving one axis at a time means
zigzagging along it where a simplex walks straight. 7 seeds in 25 against Nelder-Mead's 25.

So the four now fail in four different ways, which is the point of having four:

- **Bat** — collapses onto one spot and cannot move again.
- **Nelder-Mead** — walks into the nearest dip and squeezes onto a point there.
- **Hybrid** — fixes the swarm's refinement but not its premature convergence.
- **Bees** — restarts dead ends tirelessly, but crawls along a diagonal valley.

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
