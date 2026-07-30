# Bio-Inspired Optimization Visualizer

A browser-only teaching tool that animates the Bat Algorithm, Nelder-Mead and a memetic hybrid
of the two searching for the minimum of a 2D benchmark function, drawn as a top-down contour
map. No backend, no database, no accounts.

UI language is **English**. So are code, comments and commit messages.

## Commands

- `npm install` - install dependencies
- `npm run dev` - run the app locally (Vite dev server)
- `npm test` - run the whole test suite (Vitest, single pass)
- `npm test -- tests/core/bat.test.ts` - run one test file
- `npm run typecheck` - TypeScript, no emit
- `npm run build` - production build into `dist/`

## Architecture

One direction of dependency. `core` knows nothing about `render`, `render` knows nothing about
`ui`. Nothing points back up.

- `src/core/` - pure. No DOM, no canvas, no timers, **no `Math.random`** (use the seeded RNG).
  Optimizers are step generators: `step()` advances exactly one iteration and returns the new state.
- `src/render/` - draws a state onto a canvas. Never advances a run.
- `src/ui/` - controls, parameter panel, narrator, animation loop.
- `tests/` - Vitest, mirroring the modules it covers: all of `src/core/`, and the pure geometry
  in `src/render/` (viewport, colour ramp, marching squares). Painting is checked by looking.

Colour lives in two files by necessity - `src/ui/styles.css` for the DOM, `src/render/palette.ts`
for the canvas, which cannot read custom properties per pixel. `_docs/design-system.md`
arbitrates both. Never write a raw hex anywhere else.

## Rules

- **Zero runtime dependencies.** Dev dependencies go in `package.json`. Do not add either without asking.
- Every objective-function call goes through the evaluation counter. No exceptions - it is the
  metric the whole comparison rests on.
- Play and Step call the same `step()`. Do not write a second code path for the animation.
- Commit regularly.
- Implement against the acceptance criteria in the task. Do not change them.
- Prefer small, reviewable diffs.
- Do not modify CI/CD, secrets, or deployment configuration without asking.
- Do not mark a task as done in `_docs/tasks.md`. Only the orchestrator does that.

## Documents

- `_docs/plan.md` - what we are building and for whom. The spec; scope disputes end there.
- `_docs/tasks.md` - the backlog, ordered. One task per session.
- `_docs/process.md` - how work is organized, roles and lifecycle
- Before writing tests, read `_docs/testing-guidelines.md`
- For anything touching the UI, read `_docs/design-system.md`

## Backlog

Tasks live in `_docs/tasks.md`, in order, one per session. There is no GitHub repo yet; when
there is, the issues become the source of truth and that file gets deleted.

<!-- Keep this file SHORT. It is loaded in every single session.
     Everything else belongs in _docs/ and gets linked from here, so it is
     loaded only when it is relevant to the task at hand. -->
