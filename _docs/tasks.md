# Backlog

Ordered. Each task is one session and leaves the repo in a working state with tests passing.
Scope comes from `_docs/plan.md` — if a task seems to need something outside it, that is a
signal to stop and ask, not to widen the task.

> **Status of this file.** There is no GitHub repo yet, so this file *is* the backlog. The
> moment the tasks become GitHub issues, delete this file and stop maintaining it — two
> backlogs is no backlog.

---

## 1. Project skeleton with a passing test

Goal: `npm install && npm test` works from a clean clone and one real test passes.

Description: Scaffold Vite + TypeScript + Vitest in the repo root, with the `src/core`,
`src/render`, `src/ui` and `tests/` directories from the architecture section of the plan. The
test should exercise something real, not `expect(true)` — the sphere function returning 0 at the
origin is enough to prove the toolchain, the module resolution and the test runner all work.
Add the npm scripts, `tsconfig.json` and a Node `.gitignore`.

---

## 2. Seeded RNG and the benchmark function catalogue

Goal: `src/core/rng.ts` and `src/core/functions.ts` are done and tested, with no DOM involved.

Description: A mulberry32 seeded PRNG — same seed, same sequence, and `Math.random` never
appears anywhere in `src/core`. Then the five benchmark functions (Sphere, Rosenbrock,
Rastrigin, Ackley, Himmelblau), each exported with its domain, its known global optimum (or
optima, for Himmelblau) and a one-line description. Tests assert each function's value at its
known optimum and that two RNGs with the same seed emit identical sequences.

---

## 3. Landscape renderer: heatmap and contour lines

Goal: Given a function from the catalogue and a canvas, the landscape is drawn correctly.

Description: `src/render/landscape.ts` paints the function's value as a per-pixel `ImageData`
heatmap over its domain, overlays contour lines via marching squares, and marks the known
optimum. It needs a world-to-screen mapping that other renderers will reuse, so put that in one
place. The colour scale is fixed per function, normalised over the domain — otherwise the
colours shift while the user watches. Nothing here advances an optimizer.

---

## 4. Bat Algorithm as a step generator

Goal: `src/core/bat.ts` runs the Bat Algorithm one iteration at a time, deterministically.

Description: Define the shared optimizer contract in `src/core/types.ts` first: `step()` advances
exactly one iteration and returns the new state; the state carries everything the renderer needs
and nothing else. Then implement Yang's Bat Algorithm against it — frequency assignment,
velocity and position update, local random walk gated on the pulse rate, acceptance gated on
loudness and improvement, then the loudness and pulse updates. Positions clamp to the domain.
Every objective-function call goes through one counter. Tests: determinism under a fixed seed,
best-so-far never worsens, the evaluation count matches the expected arithmetic, and the swarm
converges on Sphere within a generous iteration budget.

---

## 5. First vertical slice: bats animating, with transport controls

Goal: Open the page, press play, and watch a bat swarm converge on Rastrigin.

Description: The milestone task — the first time the three layers are wired together, and the
biggest of the backlog. `src/render/agents.ts` draws the swarm and the best-so-far marker on top
of the landscape. `src/ui/` gets the animation loop (`requestAnimationFrame`, calling `step()` on
a fixed cadence), plus play, pause, step-one-iteration, reset and a speed slider. Play and Step
must go through the same `step()` call, so they cannot drift apart. Function and algorithm
selectors can be hardcoded for now; they get their real UI in task 8.

---

## 6. Nelder-Mead as a step generator, with the simplex on screen

Goal: The simplex animates through its operations and each one is named correctly.

Description: `src/core/nelder-mead.ts` implements the standard simplex method against the same
contract as the Bat Algorithm — order, centroid, reflection, expansion, outside contraction,
inside contraction, shrink — and reports in its state which operation it just performed. In 2D
the simplex is a triangle, so `src/render/agents.ts` grows a triangle renderer. Tests: the
operation reported matches the geometry that resulted, the method converges on Sphere and
Rosenbrock, and it does *not* find the global optimum of Rastrigin from a bad start — that
failure is the whole didactic point of the hybrid, so it deserves a test.

---

## 7. The memetic hybrid

Goal: Every N iterations the best bat is refined by Nelder-Mead, visibly.

Description: `src/core/hybrid.ts` composes the two existing optimizers and implements no search
logic of its own. It runs the Bat Algorithm and, every `N` iterations, builds a small simplex
around the best bat, runs `k` Nelder-Mead steps and writes the improved position back into the
swarm. The Nelder-Mead evaluations increment the same counter as the bats. On screen the
triangle appears over the leader during the refinement and disappears afterwards. Tests: the
refinement fires exactly on the expected iterations, the evaluation counter includes the local
search, and the hybrid beats plain Bat on Rastrigin under an equal evaluation budget.

> **Corrected after measurement.** The last criterion was wrong and has been replaced. The hybrid
> beats plain Bat on 30 seeds out of 30 on Sphere, Rosenbrock, Ackley and Himmelblau, and reaches
> Rastrigin's true optimum on 11 runs in 30 where plain Bat reaches it on none — but its *average*
> on Rastrigin is slightly worse, because the swarm fails there by converging prematurely onto the
> wrong dimple and a local search cannot undo that. The tests assert what is true, including a
> test that pins the limitation. See `_docs/plan.md`.

---

## 7b. Zoom inset for the refinement

Goal: The user can actually see the simplex work.

Description: The refinement simplex is 0.1 units wide, which is about six pixels on a 600px
canvas, and it shrinks from there. It behaves exactly as designed and is very nearly invisible —
for a teaching tool that is half a feature. Add an inset that magnifies the neighbourhood of the
best bat while a local search is running, showing the triangle reflecting and contracting at a
readable size, and closes when the refinement ends. The inset reads the same state as the main
canvas and reuses the viewport mapping with a different scale.

> **Constraint corrected while implementing.** This task originally said the inset "must not
> evaluate the function again". That was over-cautious and would have produced a worse feature —
> a blurry upscale of existing pixels, carrying no information. The concern behind it, protecting
> the run's evaluation counter, does not apply: renderers call the raw benchmark function, never
> the counted `Objective`, so no drawing can ever touch the total. The inset does re-sample, and
> only when its frame stops fitting the simplex — a handful of times per run, not per frame.

---

## 8. Parameter panel and seed control

Goal: Every parameter in the plan is editable, and a run is reproducible from its seed.

Description: A panel that swaps its contents with the selected algorithm, plus the real function
and algorithm selectors. Each parameter gets a label, a default, an enforced range and a
one-line description of what it does. The seed is shown, editable, and has a "new seed" button.
Changing anything — parameter, seed, function or algorithm — resets the run to iteration 0.
Same seed and same parameters must replay an identical run; that is worth a test at the core
level even though the panel itself is UI.

---

## 9. Convergence chart and evaluation counter

Goal: The user can see the best-so-far value falling as the run progresses.

Description: `src/render/chart.ts` draws best-so-far against iteration on its own canvas, live,
with a log-scale toggle for the functions whose optimum is 0. Alongside it, the running counters:
iteration, function evaluations, current best. Read `_docs/design-system.md` before choosing
colours or axis treatment — this chart has to look like it belongs to the same page as the
landscape.

---

## 10. Phase narrator and run summary

Goal: At any moment the user can read what the algorithm is doing right now, and why.

Description: A panel that names the current phase from the optimizer's state and explains it in
one sentence, with the matching element highlighted on the canvas. The vocabulary is already in
the state objects from tasks 4, 6 and 7 — this task presents it, it does not invent it. When a
run terminates (max iterations or tolerance), show the summary: iterations used, best value,
best position, evaluations spent and the gap to the known optimum.

---

## 11. Visual design pass

Goal: The page looks deliberate rather than assembled, and `_docs/design-system.md` describes
what is actually on screen.

Description: One pass over layout, typography, spacing, colour and focus states across the whole
page, applying `_docs/design-system.md` and updating that file wherever the implementation
settled somewhere different. Desktop-first, per the plan's non-goals; it should not break on a
tablet. Every control needs a visible focus state and a label. No behaviour changes in this task.

---

## 13. More terrains

Goal: The catalogue offers enough variety that the selector is worth using.

Description: Six more benchmark functions beside the original five — Three-hump camel, Beale,
Cross-in-tray, Griewank, Easom and Schwefel — each defeating a different naive strategy. Locate
every optimum numerically rather than copying it from a reference. Three of the new ones do not
bottom out at zero, so check that nothing in the app assumes they do.

---

## 14. The hybrid exposes both parameter sets

Goal: Selecting the hybrid gives you every knob the swarm has and every knob the simplex has.

Description: The hybrid drives two real algorithms, so its panel should show both. Write each
description once and bind it in both places, so a field cannot come to mean something subtly
different in the hybrid than on its own. Group the fields under headings, since there are enough
of them to need telling apart. Leave out any parameter the hybrid overrides internally — a slider
that does nothing is worse than no slider.

---

## 15. Bats instead of dots

Goal: The swarm looks like a swarm.

Description: Draw each agent as a bat silhouette rather than a disc, turned to face the direction
it is travelling. Trace it as a path so it stays crisp at any device pixel ratio and keeps the
same fill and dark hairline as every other mark. Check it at the size it will actually be drawn,
not at the size that makes it easy to judge.

---

## 16. The Artificial Bee Colony

Goal: A fourth algorithm, chosen because it fails differently from the other three.

Description: Karaboga's ABC (2005) — employed bees working one source each, onlookers picking by
roulette on the dance, and scouts abandoning any source that stops paying. That last phase is the
reason to add it: it is the explicit give-up-and-restart the Bat Algorithm has no version of.
Four details are easy to get wrong and must not be: only one coordinate is perturbed per
candidate; the roulette runs on transformed fitness rather than the raw objective; the step size
is dimensionless and needs no domain scaling; and at most one source is abandoned per cycle.
Measure it against the other three before claiming anything about it.

---

## 17. Bees, and the hive

Goal: The colony looks like a colony, and you can see a source dying before it is abandoned.

Description: Draw the colony as bees rather than bats — built from parts, because a bee outline
alone is an oval. Fade a source as its patience runs out, so the scout's restart reads as the end
of something. Mark the known optimum with a hive while the colony is running, which means moving
the optima out of the baked landscape layer and into the agent layer where algorithm-dependent
things belong. The bee's colour must go through the palette validator, not the eye.

---

## 18. How each algorithm works, in the app

Goal: Selecting an algorithm tells you what it does and where it fails.

Description: A collapsible panel per algorithm: a paragraph of premise, a numbered list of what
one iteration actually does, and a closing paragraph on its weakness. All four get one — giving
the newest algorithm an explanation and leaving the others bare would be worse than none. Use a
native `<details>` so it is collapsible, keyboard-reachable and screen-reader-correct without any
JavaScript.

---

## 12. Ship it: CI, deploy and README

Goal: A stranger can clone the repo, run it, test it, and also just open the live URL.

Description: Rewrite `.github/workflows/ci.yml` for Node — install, typecheck, test, build — and
deploy to Vercel when the tests pass on `main`. Write the README: what the problem is, what the
three algorithms are and why the hybrid exists, how to install, run, test and deploy, and the
live URL. Delete `START-HERE.md` or move it into `_docs/`, since it is the template's guide and
not this product's documentation.
