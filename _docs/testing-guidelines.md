# Testing guidelines

<!-- Loaded only for testing tasks. Linked from AGENTS.md. -->

## Commands

- Full suite: `npm test`
- One file: `npm test -- tests/core/bat.test.ts`
- Watch while working: `npm run test:watch`
- Types: `npm run typecheck`

## What to test

`src/core/` is pure — no DOM, no canvas, no timers — so it carries essentially all of the test
suite. That is the point of the architecture: the interesting logic is testable without a browser.

- Every acceptance criterion in the task has at least one test
- The awkward cases, not only the happy path: a run at iteration 0, a population of 1, a
  parameter at the edge of its range, a function whose optimum sits on the domain boundary,
  a degenerate simplex whose three points are collinear
- Behaviour, not implementation details

### What this project specifically has to prove

These four come up in almost every core task and are easy to leave untested:

- **Determinism.** Same seed and same parameters produce an identical sequence of states. Assert
  it by running twice and comparing, not by trusting the RNG.
- **Monotonicity.** Best-so-far never gets worse from one iteration to the next. This catches a
  whole family of acceptance-and-update bugs on its own.
- **The evaluation counter.** It must match the arithmetic you can do on paper for a known
  number of iterations, and in the hybrid it must include the Nelder-Mead evaluations. This is
  the metric the entire comparison rests on; if it drifts, every conclusion the app draws is wrong.
- **Bounds.** No agent ever leaves the function's domain.

### Convergence tests

Assert *behaviour under a budget*, never an exact value: "best value is below 1e-3 on Sphere
within 200 iterations from seed 42", not "best value equals 0.00041". Give a generous budget so
the test is not a coin flip, and always fix the seed.

The interesting one is the **negative** test: plain Nelder-Mead should *fail* to reach the global
optimum of Rastrigin from a deliberately bad start. That failure is the reason the hybrid exists,
so it is worth locking down.

### Sweeps: collect, then assert once

A test that walks tens of thousands of agent positions must **collect the violations into an array
and assert `expect(violations).toEqual([])`**, not call `expect()` per coordinate. Vitest's
`expect` is expensive: the bounds sweep written the naive way made 45,000 calls, took 5.4 seconds
and started tripping the 5-second default timeout intermittently — a test that fails only on a
slow machine is worse than one that fails always. Collecting also produces a message that names
the offending point, where a bare `toBeLessThanOrEqual` on the 12,000th agent tells you nothing.

## What not to do

- Do not weaken or delete an existing test to make a new one pass. If a test is genuinely wrong,
  say so on the task instead.
- Do not mock the thing you are trying to test. The optimizers take an RNG and a function as
  arguments precisely so nothing needs mocking — pass a stub, do not patch a module.
- Do not add a test that passes regardless of whether the code works.
- Do not test the renderers by asserting on canvas pixels. Test the pure geometry helpers
  (world-to-screen mapping, marching-squares cell classification) and leave the painting to
  visual review.

## Conventions

- Test files live in `tests/`, mirroring `src/core/`: `tests/core/bat.test.ts`
- Name tests after the behaviour: `test("best so far never worsens on Rastrigin")`
- Tests must not need network access, a browser, or manual setup
- Fix the seed in every test that touches randomness, and put the seed in the test name or a
  constant at the top — a failing stochastic test is useless if it cannot be reproduced
