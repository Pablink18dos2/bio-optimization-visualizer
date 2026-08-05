# Bio-Inspired Optimization Visualizer

Watch four optimizers hunt for the minimum of a 2D function, and watch each of them fail in a
different way.

The **Bat Algorithm** is a swarm that echolocates its way toward the best bat it has found. It
finds the right region of the map and then stalls in it, because nothing in it can give up.
The **Bee Colony** works a fixed set of food sources and abandons any that stop paying — the only
one of the four that can walk away from a dead end. **Nelder-Mead** is a triangle that reflects,
stretches and squeezes downhill; it refines beautifully and explores not at all, so it walks into
whichever dip it started nearest and collapses there. The **hybrid** runs the swarm and opens a
simplex over the best bat every few dozen iterations — a few percent of the work, spent where it
counts.

Each one carries a "How it works" panel: what it is, what one iteration actually does, and where
it falls down. That last part is the reason the app exists.

Everything runs in the browser. No backend, no database, no accounts, no network calls after the
page loads.

## The argument, in one table

Rastrigin, seed 1337, identical starting conditions:

| | Best value | Evaluations | How it ended |
|---|---|---|---|
| Bat Algorithm | 1.000197 | 6275 | budget spent, stuck on the dip next to the answer |
| Nelder-Mead | 17.909202 | 123 | simplex collapsed onto a point |
| Hybrid | 8.44e-7 | 4749 | converged |
| **Bee Colony** | **4.95e-7** | **1260** | **converged** |

Fifty times cheaper and eighteen times worse; or better than both, on fewer evaluations than the
swarm alone; or better still on a fifth of them. Every number in this repository was measured, not
assumed; the workings are in [`_docs/plan.md`](_docs/plan.md).

None of that makes the bees the right answer. On Rosenbrock's narrow diagonal valley they are the
worst of the four, because they move one coordinate at a time where a simplex walks straight.

## Running it

```bash
npm install
npm run dev      # http://localhost:5173
```

```bash
npm test         # 176 tests, no browser needed
npm run typecheck
npm run build    # static output in dist/
```

Node 22 or newer. There are no runtime dependencies — the whole thing is three dev dependencies
(Vite, TypeScript, Vitest) and about 14 kB gzipped of application code.

## Using it

The page loads paused. Pick a function and an algorithm, press **Play**, or use **Step** to
advance one iteration at a time and read what just happened.

- **Eleven terrains**, ordered easiest to hardest: Sphere, Three-hump camel, Beale, Rosenbrock,
  Himmelblau, Cross-in-tray, Griewank, Rastrigin, Ackley, Easom and Schwefel. Each defeats a
  different naive strategy — Easom is a needle in a flat plain with no gradient to follow, and
  Schwefel hides its answer near a corner, far from the basin a search naturally falls into.
- **The map** is the function seen from above. The lightest colour is the lowest value; the white
  ring is where the true minimum actually is. The colour scale is logarithmic, and says so.
- **Orange bats** are the swarm and **amber bees** are the colony, each turned to face where it is
  going; a bee fades as its source runs out of patience, and vanishes when a scout gives up on it.
  **Green** is the simplex. Nothing that moves is blue, because the landscape is blue.
- **Under the bee colony the optimum is drawn as a hive** rather than a ring. Same fact, same ink,
  different shape.
- **The seed** makes a run reproducible. The same seed, function, algorithm and parameters replay
  the identical run, every time, on any machine.
- **Evaluations, not iterations,** are the number to compare. One swarm iteration costs a whole
  population of function calls; one simplex iteration costs one or two. The convergence chart is
  plotted against evaluations for that reason.
- **The Local search panel** opens during a hybrid refinement and magnifies it. It has to: the
  refinement simplex is about six pixels wide on the main map.
- Every parameter has a description under it. This is a teaching tool; an unexplained greek
  letter teaches nothing. The hybrid drives a real swarm and a real simplex, so it exposes both
  sets in full, grouped into Schedule, Swarm and Local search.

## What is in the box

```text
src/core/     pure. No DOM, no canvas, no timers, no Math.random.
              Optimizers are step generators: step() advances exactly one iteration.
src/render/   draws a state onto a canvas. Never advances a run.
src/ui/       controls, parameter panel, narrator, animation loop.
tests/        Vitest. All of core, plus the pure geometry in render.
_docs/        the specification, the backlog, the design system, the testing guidelines.
```

The dependency arrow points one way and nothing points back. That is what makes the algorithms
testable without a browser, and what would let a backend reuse them unchanged.

## Three things worth knowing

**The Bat Algorithm stalls, and the app says so.** Measured over 25 seeds, the swarm collapses
within about 25 iterations and then moves 0.01–0.03% of the domain per iteration — a fifth of a
pixel. A parameter sweep over four parameters never shifted that. The cause is a closed loop in
the algorithm as published: the local walk is scaled by loudness, loudness only decays when a move
is accepted, and nothing is accepted because the walk is coarser than the cluster it is probing.
The narrator reports that state as **Stalled** rather than dressing it up.

**One parameter decides whether the hybrid is worth having.** The refinement simplex must be
sized to the cluster it refines, not to the domain. Over 30 seeds on an equal budget, the hybrid
with a 0.82-unit triangle beat the plain swarm on 1 run in 30; with a 0.1-unit triangle it beat it
on 30 in 30. Same code, one number.

**The hybrid does not always win, and there is a test that says so.** On Rastrigin it reaches the
true optimum on 11 runs in 30 where the plain swarm reaches it on none — but its *average* is
slightly worse, because the swarm fails there by converging prematurely and a local search can
only polish whichever dip it is handed. When it locks onto a wrong one, it locks on harder.

## Deployment

Live at **<https://bio-optimization-visualizer.vercel.app>**.

`npm run build` produces a fully static `dist/`. Any static host will serve it with no
configuration and no environment variables.

Vercel is connected to this repository and deploys every push to `main`, with previews for other
branches. CI runs install, typecheck, test and build separately on every push and pull request.

The two are independent, which is worth knowing: **a red CI run does not stop a deploy.**
[`.github/workflows/ci.yml`](.github/workflows/ci.yml) explains how to gate publishing behind
green tests if you want that instead.

## Non-goals

Deliberately absent, so the scope stops growing: user-defined functions, more than two dimensions,
saved or shared runs, exports of any kind, combinatorial problems, a side-by-side comparison view,
a 3D surface, and a mobile-first layout. The reasoning for each is in
[`_docs/plan.md`](_docs/plan.md).

## Licence

MIT.
